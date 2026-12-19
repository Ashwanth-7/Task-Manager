package com.example.taskmanager.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.example.taskmanager.config.RateLimitConfig;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class LoginRateLimiterTest {

    @Test
    void blocksAttemptsAboveLimitAndResetsAfterWindow() {
        AtomicReference<Instant> current = new AtomicReference<>(
                Instant.parse("2026-12-19T12:00:00Z"));
        Clock mutableClock = new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return current.get();
            }
        };

        LoginRateLimiter limiter = new LoginRateLimiter(
                new RateLimitConfig(3, Duration.ofMinutes(1)), mutableClock);

        assertThat(limiter.allowAttempt("ip:1.2.3.4")).isTrue();
        assertThat(limiter.allowAttempt("ip:1.2.3.4")).isTrue();
        assertThat(limiter.allowAttempt("ip:1.2.3.4")).isTrue();
        assertThat(limiter.allowAttempt("ip:1.2.3.4")).isFalse();

        // Advance beyond the window; attempts should be permitted again.
        current.set(current.get().plusSeconds(61));
        assertThat(limiter.allowAttempt("ip:1.2.3.4")).isTrue();
    }

    @Test
    void resetClearsCounterForKey() {
        LoginRateLimiter limiter = new LoginRateLimiter(
                new RateLimitConfig(1, Duration.ofMinutes(1)),
                Clock.fixed(Instant.parse("2026-12-19T12:00:00Z"), ZoneOffset.UTC));

        assertThat(limiter.allowAttempt("ip-email:1.2.3.4:a@b.com")).isTrue();
        assertThat(limiter.allowAttempt("ip-email:1.2.3.4:a@b.com")).isFalse();

        limiter.reset("ip-email:1.2.3.4:a@b.com");
        assertThat(limiter.allowAttempt("ip-email:1.2.3.4:a@b.com")).isTrue();
    }
}
