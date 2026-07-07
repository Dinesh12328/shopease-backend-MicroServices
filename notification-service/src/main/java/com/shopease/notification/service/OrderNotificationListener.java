package com.shopease.notification.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class OrderNotificationListener {
    private static final Logger log = LoggerFactory.getLogger(OrderNotificationListener.class);

    private final ObjectMapper objectMapper;
    private final JavaMailSender mailSender;
    private final boolean mailEnabled;
    private final String from;

    public OrderNotificationListener(
        ObjectMapper objectMapper,
        JavaMailSender mailSender,
        @Value("${app.mail.enabled:false}") boolean mailEnabled,
        @Value("${app.mail.from}") String from) {
        this.objectMapper = objectMapper;
        this.mailSender = mailSender;
        this.mailEnabled = mailEnabled;
        this.from = from;
    }

    @KafkaListener(topics = "${app.topics.order-events}")
    public void onOrderPlaced(String payload) throws JsonProcessingException {
        OrderPlacedEvent event = objectMapper.readValue(payload, OrderPlacedEvent.class);
        String subject = "ShopEase order #" + event.orderId() + " confirmed";
        String body = "Your order for " + event.quantity() + " x " + event.productName()
            + " is confirmed. Total: " + event.totalAmount();

        if (!mailEnabled) {
            log.info("Email simulation -> to={}, subject={}, body={}",
                event.userEmail(), subject, body);
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(event.userEmail());
        message.setSubject(subject);
        message.setText(body);
        mailSender.send(message);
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
