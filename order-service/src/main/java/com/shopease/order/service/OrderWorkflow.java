package com.shopease.order.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shopease.order.client.PaymentClient;
import com.shopease.order.client.ProductClient;
import com.shopease.order.domain.CustomerOrder;
import com.shopease.order.domain.OrderRepository;
import com.shopease.order.domain.OrderStatus;
import java.math.BigDecimal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class OrderWorkflow {
    private final OrderRepository repository;
    private final ProductClient productClient;
    private final PaymentClient paymentClient;
    private final KafkaTemplate<String, String> kafkaTemplate;
    private final ObjectMapper objectMapper;
    private final String orderEventsTopic;

    public OrderWorkflow(
        OrderRepository repository,
        ProductClient productClient,
        PaymentClient paymentClient,
        KafkaTemplate<String, String> kafkaTemplate,
        ObjectMapper objectMapper,
        @Value("${app.topics.order-events}") String orderEventsTopic) {
        this.repository = repository;
        this.productClient = productClient;
        this.paymentClient = paymentClient;
        this.kafkaTemplate = kafkaTemplate;
        this.objectMapper = objectMapper;
        this.orderEventsTopic = orderEventsTopic;
    }

    public CustomerOrder place(PlaceOrderCommand command) {
        ProductClient.StockResponse stock = productClient.reserve(
            command.productId(), new ProductClient.StockRequest(command.quantity()));
        if (!stock.available() || stock.unitPrice() == null) {
            throw new ResponseStatusException(
                HttpStatus.CONFLICT, "Product is out of stock or product service is unavailable");
        }

        BigDecimal total = stock.unitPrice().multiply(BigDecimal.valueOf(command.quantity()));
        CustomerOrder order = repository.save(new CustomerOrder(
            command.userId(), command.userEmail(), command.productId(), stock.productName(),
            command.quantity(), total, OrderStatus.CONFIRMED));

        PaymentClient.PaymentResponse payment = paymentClient.pay(
            new PaymentClient.PaymentRequest(order.getId(), total, command.paymentMethod()));
        if (!"CONFIRMED".equals(payment.status())) {
            repository.delete(order);
            productClient.release(command.productId(),
                new ProductClient.StockRequest(command.quantity()));
            throw new ResponseStatusException(
                HttpStatus.PAYMENT_REQUIRED, "Payment was not confirmed: " + payment.status());
        }

        publish(new OrderPlacedEvent(order.getId(), order.getUserEmail(), order.getProductName(),
            order.getQuantity(), order.getTotalAmount(), order.getStatus().name()));
        return order;
    }

    private void publish(OrderPlacedEvent event) {
        try {
            kafkaTemplate.send(orderEventsTopic, event.orderId().toString(),
                objectMapper.writeValueAsString(event));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize order event", exception);
        }
    }

    public record PlaceOrderCommand(
        Long userId,
        String userEmail,
        Long productId,
        int quantity,
        String paymentMethod) {
    }

    public record OrderPlacedEvent(
        Long orderId,
        String userEmail,
        String productName,
        int quantity,
        BigDecimal totalAmount,
        String status) {
    }
}
