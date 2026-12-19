package com.example.taskmanager.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.example.taskmanager.common.ConflictException;
import com.example.taskmanager.common.TooManyRequestsException;
import com.example.taskmanager.common.UnauthorizedException;
import com.example.taskmanager.config.AccountLockoutProperties;
import com.example.taskmanager.config.JwtProperties;
import com.example.taskmanager.config.RateLimitConfig;
import com.example.taskmanager.security.JwtService;
import com.example.taskmanager.security.LoginRateLimiter;
import com.example.taskmanager.security.RefreshTokenService;
import com.example.taskmanager.user.User;
import com.example.taskmanager.user.UserRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-19T12:00:00Z");

    private UserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        // Use BCrypt with low cost in unit test for speed; production bean uses Argon2id.
        passwordEncoder = new BCryptPasswordEncoder(4);
        String secret = Base64.getEncoder()
                .encodeToString("0123456789abcdef0123456789abcdef".getBytes());
        JwtService jwtService = new JwtService(
                new JwtProperties(secret, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7)),
                Clock.fixed(NOW, ZoneOffset.UTC));
        RefreshTokenService refreshTokenService = mock(RefreshTokenService.class);
        LoginRateLimiter rateLimiter = new LoginRateLimiter(
                new RateLimitConfig(3, Duration.ofMinutes(1)),
                Clock.fixed(NOW, ZoneOffset.UTC));
        AccountLockoutProperties lockout = new AccountLockoutProperties(2, Duration.ofMinutes(15));

        authService = new AuthService(
                userRepository,
                passwordEncoder,
                jwtService,
                refreshTokenService,
                rateLimiter,
                lockout,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void registerNormalizesEmailAndRejectsDuplicates() {
        when(userRepository.existsByEmail("alice@example.com")).thenReturn(false).thenReturn(true);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserResponse created = authService.register(
                new RegisterRequest("  Alice@Example.com ", "a-very-strong-password", " Alice "));

        assertThat(created.email()).isEqualTo("alice@example.com");
        assertThat(created.displayName()).isEqualTo("Alice");

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("alice@example.com", "another-strong-password", "Alice")))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void loginReturnsGenericErrorAndLocksAccountAfterMaxFailures() {
        User user = new User(
                "alice@example.com",
                passwordEncoder.encode("correct-horse-battery"),
                "Alice");
        when(userRepository.findByEmail("alice@example.com")).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("alice@example.com", "wrong-password"), "127.0.0.1"))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid email or password.");

        assertThat(user.getFailedLogins()).isEqualTo(1);
        assertThat(user.getLockedUntil()).isNull();

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("alice@example.com", "wrong-password"), "127.0.0.1"))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessage("Invalid email or password.");

        assertThat(user.isLocked(NOW)).isTrue();
    }

    @Test
    void loginEnforcesRateLimit() {
        when(userRepository.findByEmail("unknown@example.com")).thenReturn(Optional.empty());

        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> authService.login(
                    new LoginRequest("unknown@example.com", "wrong-password"), "10.0.0.1"))
                    .isInstanceOf(UnauthorizedException.class);
        }

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("unknown@example.com", "wrong-password"), "10.0.0.1"))
                .isInstanceOf(TooManyRequestsException.class);
    }
}
