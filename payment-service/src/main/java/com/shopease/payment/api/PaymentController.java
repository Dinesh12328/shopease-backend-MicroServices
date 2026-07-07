package com.shopease.payment.api;

import com.shopease.payment.domain.Payment;
import com.shopease.payment.domain.PaymentRepository;
import com.shopease.payment.domain.PaymentStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class PaymentController {
    private final PaymentRepository repository;

    public PaymentController(PaymentRepository repository) {
        this.repository = repository;
    }

    @PostMapping("/pay")
    PaymentResponse pay(@Valid @RequestBody PaymentRequest request) {
        return repository.findByOrderId(request.orderId())
            .map(PaymentResponse::from)
            .orElseGet(() -> {
                PaymentStatus status = request.method().toLowerCase(Locale.ROOT).contains("decline")
                    ? PaymentStatus.DECLINED
                    : PaymentStatus.CONFIRMED;
                return PaymentResponse.from(repository.save(new Payment(
                    request.orderId(), request.amount(), request.method(), status)));
            });
    }

    @GetMapping("/payments/{orderId}")
    PaymentResponse status(@PathVariable Long orderId) {
        return repository.findByOrderId(orderId)
            .map(PaymentResponse::from)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found"));
    }

    public record PaymentRequest(
        @NotNull Long orderId,
        @NotNull @DecimalMin("0.01") BigDecimal amount,
        @NotBlank String method) {
    }

    public record PaymentResponse(
        Long paymentId,
        Long orderId,
        BigDecimal amount,
        String method,
        String status) {
        static PaymentResponse from(Payment payment) {
            return new PaymentResponse(payment.getId(), payment.getOrderId(), payment.getAmount(),
                payment.getMethod(), payment.getStatus().name());
        }
    }
}
