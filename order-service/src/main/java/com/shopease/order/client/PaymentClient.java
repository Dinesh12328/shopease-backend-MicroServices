package com.shopease.order.client;

import java.math.BigDecimal;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "payment-service", fallback = PaymentClientFallback.class)
public interface PaymentClient {
    @PostMapping("/api/pay")
    PaymentResponse pay(@RequestBody PaymentRequest request);

    record PaymentRequest(Long orderId, BigDecimal amount, String method) {
    }

    record PaymentResponse(
        Long paymentId,
        Long orderId,
        BigDecimal amount,
        String method,
        String status) {
    }
}
