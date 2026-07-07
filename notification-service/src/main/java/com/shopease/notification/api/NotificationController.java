package com.shopease.notification.api;

import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {
    private final boolean mailEnabled;

    public NotificationController(@Value("${app.mail.enabled:false}") boolean mailEnabled) {
        this.mailEnabled = mailEnabled;
    }

    @GetMapping("/status")
    Map<String, Object> status() {
        return Map.of("service", "notification-service", "mailEnabled", mailEnabled);
    }
}
