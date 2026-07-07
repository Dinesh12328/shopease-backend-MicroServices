package com.shopease.product.api;

import com.shopease.product.domain.Product;
import com.shopease.product.domain.ProductRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/products")
public class ProductController {
    private final ProductRepository repository;

    public ProductController(ProductRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    List<ProductResponse> all() {
        return repository.findAll().stream().map(ProductResponse::from).toList();
    }

    @GetMapping("/{id}")
    ProductResponse one(@PathVariable Long id) {
        return ProductResponse.from(find(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ProductResponse create(@Valid @RequestBody CreateProductRequest request) {
        return ProductResponse.from(repository.save(
            new Product(request.name(), request.price(), request.stock())));
    }

    @PostMapping("/{id}/reserve")
    @Transactional
    StockResponse reserve(@PathVariable Long id, @Valid @RequestBody StockRequest request) {
        Product product = find(id);
        boolean reserved = product.reserve(request.quantity());
        return new StockResponse(reserved, product.getId(), product.getName(),
            product.getPrice(), request.quantity(), product.getStock());
    }

    @PostMapping("/{id}/release")
    @Transactional
    StockResponse release(@PathVariable Long id, @Valid @RequestBody StockRequest request) {
        Product product = find(id);
        product.release(request.quantity());
        return new StockResponse(true, product.getId(), product.getName(),
            product.getPrice(), request.quantity(), product.getStock());
    }

    private Product find(Long id) {
        return repository.findById(id)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Product not found"));
    }

    public record CreateProductRequest(
        @NotBlank String name,
        @DecimalMin("0.01") BigDecimal price,
        @Min(0) int stock) {
    }

    public record StockRequest(@Min(1) int quantity) {
    }

    public record ProductResponse(Long id, String name, BigDecimal price, int stock) {
        static ProductResponse from(Product product) {
            return new ProductResponse(product.getId(), product.getName(),
                product.getPrice(), product.getStock());
        }
    }

    public record StockResponse(
        boolean available,
        Long productId,
        String productName,
        BigDecimal unitPrice,
        int quantity,
        int remainingStock) {
    }
}
