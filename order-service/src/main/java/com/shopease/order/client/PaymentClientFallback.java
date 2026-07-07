package com.shopease.order.client;

import org.springframework.stereotype.Component;

@Component
public class PaymentClientFallback implements PaymentClient {
    @Override
    public PaymentResponse pay(PaymentRequest request) {
        return new PaymentResponse(null, request.orderId(), request.amount(),
            request.method(), "UNAVAILABLE");
    }
}
