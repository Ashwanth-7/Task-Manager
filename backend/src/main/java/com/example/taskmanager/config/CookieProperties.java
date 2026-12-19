package com.example.taskmanager.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app.cookies")
public record CookieProperties(
        boolean secure,
        String sameSite,
        String accessCookieName,
        String refreshCookieName
) {
}
