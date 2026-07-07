package com.shopease.product;

import com.shopease.product.domain.Product;
import com.shopease.product.domain.ProductRepository;
import java.math.BigDecimal;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class ProductServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(ProductServiceApplication.class, args);
    }

    @Bean
    CommandLineRunner seedProducts(ProductRepository repository) {
        return args -> {
            if (repository.count() == 0) {
                repository.save(new Product("Mechanical Keyboard", new BigDecimal("89.99"), 25));
                repository.save(new Product("Wireless Mouse", new BigDecimal("39.99"), 40));
            }
        };
    }
}
