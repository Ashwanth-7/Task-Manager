package com.example.taskmanager.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.rate-limit")
public record RateLimitConfig(
        int loginMaxAttempts,
        Duration loginWindow
) {
}
