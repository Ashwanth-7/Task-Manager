package com.example.taskmanager.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(
        String secret,
        String issuer,
        Duration accessTtl,
        Duration refreshTtl
) {
    @Override
    public String toString() {
        return "JwtProperties[secret=REDACTED, issuer=" + issuer
                + ", accessTtl=" + accessTtl + ", refreshTtl=" + refreshTtl + "]";
    }
}
