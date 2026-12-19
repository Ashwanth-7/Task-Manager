package com.example.taskmanager.auth;

import com.example.taskmanager.common.ConflictException;
import com.example.taskmanager.common.TooManyRequestsException;
import com.example.taskmanager.common.UnauthorizedException;
import com.example.taskmanager.config.AccountLockoutProperties;
import com.example.taskmanager.security.JwtService;
import com.example.taskmanager.security.LoginRateLimiter;
import com.example.taskmanager.security.RefreshTokenService;
import com.example.taskmanager.user.User;
import com.example.taskmanager.user.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final String INVALID_CREDENTIALS_MESSAGE = "Invalid email or password.";
    private static final String RATE_LIMIT_MESSAGE =
            "Too many login attempts. Please wait a moment and try again.";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final LoginRateLimiter loginRateLimiter;
    private final AccountLockoutProperties lockoutProperties;
    private final Clock clock;
    private final String dummyHash;

    @Autowired
    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            RefreshTokenService refreshTokenService,
            LoginRateLimiter loginRateLimiter,
            AccountLockoutProperties lockoutProperties
    ) {
        this(
                userRepository,
                passwordEncoder,
                jwtService,
                refreshTokenService,
                loginRateLimiter,
                lockoutProperties,
                Clock.systemUTC()
        );
    }

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            RefreshTokenService refreshTokenService,
            LoginRateLimiter loginRateLimiter,
            AccountLockoutProperties lockoutProperties,
            Clock clock
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.loginRateLimiter = loginRateLimiter;
        this.lockoutProperties = lockoutProperties;
        this.clock = clock;
        this.dummyHash = passwordEncoder.encode("timing-mitigation-placeholder-password");
    }

    @Transactional
    public UserResponse register(RegisterRequest request) {
        String email = normalizeEmail(request.email());
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException("An account with this email already exists.");
        }

        String displayName = normalizeDisplayName(request.displayName());
        String passwordHash = passwordEncoder.encode(request.password());
        User saved = userRepository.save(new User(email, passwordHash, displayName));
        return UserResponse.from(saved);
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthResult login(LoginRequest request, String clientIp) {
        String email = normalizeEmail(request.email());
        String ipKey = "ip:" + (clientIp == null ? "unknown" : clientIp);
        String comboKey = "ip-email:" + (clientIp == null ? "unknown" : clientIp) + ":" + email;

        if (!loginRateLimiter.allowAttempt(ipKey) || !loginRateLimiter.allowAttempt(comboKey)) {
            throw new TooManyRequestsException(RATE_LIMIT_MESSAGE);
        }

        Instant now = clock.instant();
        Optional<User> maybeUser = userRepository.findByEmail(email);

        if (maybeUser.isEmpty()) {
            passwordEncoder.matches(request.password(), dummyHash);
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        User user = maybeUser.get();
        if (user.isLocked(now)) {
            passwordEncoder.matches(request.password(), dummyHash);
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            user.recordFailedLogin(
                    lockoutProperties.maxFailedAttempts(),
                    now.plus(lockoutProperties.duration())
            );
            userRepository.save(user);
            throw new UnauthorizedException(INVALID_CREDENTIALS_MESSAGE);
        }

        user.resetFailedLogins();
        userRepository.save(user);
        loginRateLimiter.reset(comboKey);

        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail());
        var refreshToken = refreshTokenService.issueNewFamily(user);
        return new AuthResult(UserResponse.from(user), accessToken, refreshToken.rawToken());
    }

    @Transactional(noRollbackFor = UnauthorizedException.class)
    public TokenPair refresh(String rawRefreshToken) {
        var rotated = refreshTokenService.rotate(rawRefreshToken);
        User user = rotated.user();
        String accessToken = jwtService.generateAccessToken(user.getId(), user.getEmail());
        return new TokenPair(accessToken, rotated.rawToken());
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        refreshTokenService.revokeByRawToken(rawRefreshToken);
    }

    @Transactional(readOnly = true)
    public UserResponse getCurrentUser(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UnauthorizedException("Authentication required."));
        return UserResponse.from(user);
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeDisplayName(String displayName) {
        if (displayName == null) {
            return null;
        }
        String trimmed = displayName.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    public record AuthResult(UserResponse user, String accessToken, String refreshToken) {
        @Override
        public String toString() {
            return "AuthResult[userId=" + user.id() + ", tokens=REDACTED]";
        }
    }

    public record TokenPair(String accessToken, String refreshToken) {
        @Override
        public String toString() {
            return "TokenPair[redacted]";
        }
    }
}
