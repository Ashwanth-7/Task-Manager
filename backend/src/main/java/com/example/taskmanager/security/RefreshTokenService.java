package com.example.taskmanager.security;

import com.example.taskmanager.common.UnauthorizedException;
import com.example.taskmanager.config.JwtProperties;
import com.example.taskmanager.user.User;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RefreshTokenService {

    private static final Logger log = LoggerFactory.getLogger(RefreshTokenService.class);
    private static final int TOKEN_BYTE_LENGTH = 32;

    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtProperties jwtProperties;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Clock clock;

    @Autowired
    public RefreshTokenService(
            RefreshTokenRepository refreshTokenRepository,
            JwtProperties jwtProperties
    ) {
        this(refreshTokenRepository, jwtProperties, Clock.systemUTC());
    }

    public RefreshTokenService(
            RefreshTokenRepository refreshTokenRepository,
            JwtProperties jwtProperties,
            Clock clock
    ) {
        this.refreshTokenRepository = refreshTokenRepository;
        this.jwtProperties = jwtProperties;
        this.clock = clock;
    }

    @Transactional
    public IssuedRefreshToken issueNewFamily(User user) {
        String familyId = UUID.randomUUID().toString();
        return createToken(user, familyId);
    }

    @Transactional
    public IssuedRefreshToken rotate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new UnauthorizedException("Invalid refresh token.");
        }

        String tokenHash = hashToken(rawToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token."));

        Instant now = clock.instant();

        // Reuse detection: presenting an already-revoked token compromises the entire family.
        if (existing.isRevoked()) {
            log.warn("Refresh token reuse detected for familyId={} userId={}",
                    existing.getFamilyId(), existing.getUser().getId());
            refreshTokenRepository.revokeFamily(existing.getFamilyId(), now);
            throw new UnauthorizedException("Session invalidated. Please sign in again.");
        }

        if (existing.isExpired(now)) {
            existing.revoke(now);
            throw new UnauthorizedException("Refresh token expired. Please sign in again.");
        }

        existing.revoke(now);
        return createToken(existing.getUser(), existing.getFamilyId());
    }

    @Transactional
    public void revokeByRawToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return;
        }
        String tokenHash = hashToken(rawToken);
        Instant now = clock.instant();
        refreshTokenRepository.findByTokenHash(tokenHash)
                .ifPresent(token -> refreshTokenRepository.revokeFamily(token.getFamilyId(), now));
    }

    private IssuedRefreshToken createToken(User user, String familyId) {
        byte[] rawBytes = new byte[TOKEN_BYTE_LENGTH];
        secureRandom.nextBytes(rawBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(rawBytes);
        String tokenHash = hashToken(rawToken);
        Instant expiresAt = clock.instant().plus(jwtProperties.refreshTtl());

        RefreshToken entity = new RefreshToken(user, familyId, tokenHash, expiresAt);
        refreshTokenRepository.save(entity);
        return new IssuedRefreshToken(rawToken, user, familyId, expiresAt);
    }

    public static String hashToken(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", ex);
        }
    }

    public record IssuedRefreshToken(
            String rawToken,
            User user,
            String familyId,
            Instant expiresAt
    ) {
        @Override
        public String toString() {
            return "IssuedRefreshToken[redacted, familyId=" + familyId + "]";
        }
    }
}
