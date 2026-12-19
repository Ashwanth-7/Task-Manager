package com.example.taskmanager.security;

import com.example.taskmanager.config.RateLimitConfig;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
public class LoginRateLimiter {

    private final int maxAttempts;
    private final java.time.Duration window;
    private final Clock clock;
    private final ConcurrentHashMap<String, Deque<Instant>> attempts = new ConcurrentHashMap<>();

    @Autowired
    public LoginRateLimiter(RateLimitConfig config) {
        this(config, Clock.systemUTC());
    }

    public LoginRateLimiter(RateLimitConfig config, Clock clock) {
        this.maxAttempts = config.loginMaxAttempts();
        this.window = config.loginWindow();
        this.clock = clock;
    }

    /**
     * Checks whether a login attempt is allowed for the given key (e.g., IP or IP+email)
     * and records the attempt if permitted.
     */
    public boolean allowAttempt(String key) {
        Instant now = clock.instant();
        Instant cutoff = now.minus(window);
        boolean[] allowed = {false};

        attempts.compute(key, (ignored, deque) -> {
            Deque<Instant> timestamps = deque != null ? deque : new ArrayDeque<>();
            while (!timestamps.isEmpty() && !timestamps.peekFirst().isAfter(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() < maxAttempts) {
                timestamps.addLast(now);
                allowed[0] = true;
            }
            return timestamps;
        });

        return allowed[0];
    }

    public void reset(String key) {
        attempts.remove(key);
    }
}
