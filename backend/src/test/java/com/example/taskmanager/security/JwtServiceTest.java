package com.example.taskmanager.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.example.taskmanager.config.JwtProperties;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class JwtServiceTest {

    private static final String SECRET_A = Base64.getEncoder()
            .encodeToString("0123456789abcdef0123456789abcdef".getBytes());
    private static final String SECRET_B = Base64.getEncoder()
            .encodeToString("fedcba9876543210fedcba9876543210".getBytes());

    @Test
    void generatesAndParsesValidAccessToken() {
        Instant now = Instant.parse("2026-12-19T12:00:00Z");
        JwtProperties props = new JwtProperties(
                SECRET_A, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7));
        JwtService service = new JwtService(props, Clock.fixed(now, ZoneOffset.UTC));

        String token = service.generateAccessToken(42L, "alice@example.com");
        var parsed = service.parseAccessToken(token);

        assertThat(parsed).isPresent();
        assertThat(parsed.get().id()).isEqualTo(42L);
        assertThat(parsed.get().email()).isEqualTo("alice@example.com");
    }

    @Test
    void rejectsExpiredToken() {
        Instant issuedAt = Instant.parse("2026-12-19T12:00:00Z");
        JwtProperties props = new JwtProperties(
                SECRET_A, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7));
        JwtService issuer = new JwtService(props, Clock.fixed(issuedAt, ZoneOffset.UTC));
        JwtService verifierLater = new JwtService(
                props, Clock.fixed(issuedAt.plus(Duration.ofMinutes(16)), ZoneOffset.UTC));

        String token = issuer.generateAccessToken(42L, "alice@example.com");

        assertThat(verifierLater.parseAccessToken(token)).isEmpty();
    }

    @Test
    void rejectsTokenSignedWithDifferentSecret() {
        Instant now = Instant.parse("2026-12-19T12:00:00Z");
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        JwtService signer = new JwtService(
                new JwtProperties(SECRET_A, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7)),
                clock);
        JwtService verifier = new JwtService(
                new JwtProperties(SECRET_B, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7)),
                clock);

        String token = signer.generateAccessToken(42L, "alice@example.com");

        assertThat(verifier.parseAccessToken(token)).isEmpty();
    }

    @Test
    void rejectsShortSecretAtStartup() {
        String shortSecret = Base64.getEncoder().encodeToString("too-short".getBytes());
        JwtProperties props = new JwtProperties(
                shortSecret, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7));

        assertThatThrownBy(() -> new JwtService(props))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("32 bytes");
    }
}
