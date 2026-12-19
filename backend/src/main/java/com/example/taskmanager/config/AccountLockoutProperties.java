package com.example.taskmanager.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.account-lockout")
public record AccountLockoutProperties(
        int maxFailedAttempts,
        Duration duration
) {
}
