package com.shopease.order.client;

import java.math.BigDecimal;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "product-service", fallback = ProductClientFallback.class)
public interface ProductClient {
    @PostMapping("/api/products/{id}/reserve")
    StockResponse reserve(@PathVariable("id") Long productId, @RequestBody StockRequest request);

    @PostMapping("/api/products/{id}/release")
    StockResponse release(@PathVariable("id") Long productId, @RequestBody StockRequest request);

    record StockRequest(int quantity) {
    }

    record StockResponse(
        boolean available,
        Long productId,
        String productName,
        BigDecimal unitPrice,
        int quantity,
        int remainingStock) {
    }
}
