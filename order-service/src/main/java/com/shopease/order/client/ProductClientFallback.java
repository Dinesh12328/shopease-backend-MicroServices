package com.shopease.order.client;

import org.springframework.stereotype.Component;

@Component
public class ProductClientFallback implements ProductClient {
    @Override
    public StockResponse reserve(Long productId, StockRequest request) {
        return new StockResponse(false, productId, "Unavailable", null,
            request.quantity(), 0);
    }

    @Override
    public StockResponse release(Long productId, StockRequest request) {
        return new StockResponse(false, productId, "Unavailable", null,
            request.quantity(), 0);
    }
}
