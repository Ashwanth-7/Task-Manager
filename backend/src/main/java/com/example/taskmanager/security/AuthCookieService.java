package com.example.taskmanager.security;

import com.example.taskmanager.config.CookieProperties;
import com.example.taskmanager.config.JwtProperties;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.Optional;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

@Service
public class AuthCookieService {

    private final CookieProperties cookieProperties;
    private final JwtProperties jwtProperties;

    public AuthCookieService(CookieProperties cookieProperties, JwtProperties jwtProperties) {
        this.cookieProperties = cookieProperties;
        this.jwtProperties = jwtProperties;
    }

    public ResponseCookie createAccessCookie(String token) {
        return buildCookie(
                cookieProperties.accessCookieName(),
                token,
                "/api",
                jwtProperties.accessTtl()
        );
    }

    public ResponseCookie createRefreshCookie(String rawRefreshToken) {
        return buildCookie(
                cookieProperties.refreshCookieName(),
                rawRefreshToken,
                "/api/auth",
                jwtProperties.refreshTtl()
        );
    }

    public ResponseCookie clearAccessCookie() {
        return buildCookie(cookieProperties.accessCookieName(), "", "/api", Duration.ZERO);
    }

    public ResponseCookie clearRefreshCookie() {
        return buildCookie(cookieProperties.refreshCookieName(), "", "/api/auth", Duration.ZERO);
    }

    public Optional<String> extractAccessToken(HttpServletRequest request) {
        return extractCookie(request, cookieProperties.accessCookieName());
    }

    public Optional<String> extractRefreshToken(HttpServletRequest request) {
        return extractCookie(request, cookieProperties.refreshCookieName());
    }

    private ResponseCookie buildCookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(cookieProperties.secure())
                .sameSite(cookieProperties.sameSite())
                .path(path)
                .maxAge(maxAge)
                .build();
    }

    private Optional<String> extractCookie(HttpServletRequest request, String name) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return Optional.empty();
        }
        for (Cookie cookie : cookies) {
            if (name.equals(cookie.getName())) {
                String value = cookie.getValue();
                return (value == null || value.isBlank()) ? Optional.empty() : Optional.of(value);
            }
        }
        return Optional.empty();
    }
}
