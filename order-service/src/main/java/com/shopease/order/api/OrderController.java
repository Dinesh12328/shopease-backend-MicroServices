package com.shopease.order.api;

import com.shopease.order.domain.CustomerOrder;
import com.shopease.order.domain.OrderRepository;
import com.shopease.order.service.OrderWorkflow;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderWorkflow workflow;
    private final OrderRepository repository;

    public OrderController(OrderWorkflow workflow, OrderRepository repository) {
        this.workflow = workflow;
        this.repository = repository;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrderResponse place(@Valid @RequestBody PlaceOrderRequest request) {
        return OrderResponse.from(workflow.place(new OrderWorkflow.PlaceOrderCommand(
            request.userId(), request.userEmail(), request.productId(),
            request.quantity(), request.paymentMethod())));
    }

    @GetMapping("/{id}")
    OrderResponse one(@PathVariable Long id) {
        return repository.findById(id).map(OrderResponse::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
    }

    @GetMapping
    List<OrderResponse> forUser(@RequestParam @NotNull Long userId) {
        return repository.findByUserIdOrderByCreatedAtDesc(userId)
            .stream().map(OrderResponse::from).toList();
    }

    public record PlaceOrderRequest(
        @NotNull Long userId,
        @Email @NotBlank String userEmail,
        @NotNull Long productId,
        @Min(1) int quantity,
        @NotBlank String paymentMethod) {
    }

    public record OrderResponse(
        Long id,
        Long userId,
        String userEmail,
        Long productId,
        String productName,
        int quantity,
        BigDecimal totalAmount,
        String status,
        Instant createdAt) {
        static OrderResponse from(CustomerOrder order) {
            return new OrderResponse(order.getId(), order.getUserId(), order.getUserEmail(),
                order.getProductId(), order.getProductName(), order.getQuantity(),
                order.getTotalAmount(), order.getStatus().name(), order.getCreatedAt());
        }
    }
}
