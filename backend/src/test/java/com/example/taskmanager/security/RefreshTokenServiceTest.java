package com.example.taskmanager.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.taskmanager.common.UnauthorizedException;
import com.example.taskmanager.config.JwtProperties;
import com.example.taskmanager.user.User;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class RefreshTokenServiceTest {

    private static final Instant NOW = Instant.parse("2026-12-19T12:00:00Z");

    private RefreshTokenRepository repository;
    private RefreshTokenService service;
    private User user;

    @BeforeEach
    void setUp() {
        repository = mock(RefreshTokenRepository.class);
        String secret = Base64.getEncoder()
                .encodeToString("0123456789abcdef0123456789abcdef".getBytes());
        JwtProperties properties = new JwtProperties(
                secret, "task-manager", Duration.ofMinutes(15), Duration.ofDays(7));
        service = new RefreshTokenService(
                repository, properties, Clock.fixed(NOW, ZoneOffset.UTC));
        user = new User("alice@example.com", "hashed", "Alice");
    }

    @Test
    void issueNewFamilyStoresOnlySha256Hash() {
        when(repository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        var issued = service.issueNewFamily(user);

        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(repository).save(captor.capture());
        RefreshToken saved = captor.getValue();

        assertThat(saved.getTokenHash()).hasSize(64);
        assertThat(saved.getTokenHash()).isNotEqualTo(issued.rawToken());
        assertThat(saved.getTokenHash()).isEqualTo(RefreshTokenService.hashToken(issued.rawToken()));
        assertThat(saved.getFamilyId()).isEqualTo(issued.familyId());
    }

    @Test
    void rotateRevokesOldTokenAndKeepsSameFamily() {
        String rawOld = "old-token-value";
        String oldHash = RefreshTokenService.hashToken(rawOld);
        RefreshToken existing = new RefreshToken(
                user, "family-1", oldHash, NOW.plus(Duration.ofDays(1)));
        when(repository.findByTokenHash(oldHash)).thenReturn(Optional.of(existing));
        when(repository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        var rotated = service.rotate(rawOld);

        assertThat(existing.isRevoked()).isTrue();
        assertThat(rotated.familyId()).isEqualTo("family-1");
        assertThat(rotated.rawToken()).isNotEqualTo(rawOld);
    }

    @Test
    void reuseOfRevokedTokenRevokesEntireFamily() {
        String rawReused = "reused-token-value";
        String hash = RefreshTokenService.hashToken(rawReused);
        RefreshToken revoked = new RefreshToken(
                user, "family-compromised", hash, NOW.plus(Duration.ofDays(1)));
        revoked.revoke(NOW.minusSeconds(30));

        when(repository.findByTokenHash(hash)).thenReturn(Optional.of(revoked));

        assertThatThrownBy(() -> service.rotate(rawReused))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("invalidated");

        verify(repository).revokeFamily("family-compromised", NOW);
    }

    @Test
    void rejectsExpiredToken() {
        String rawExpired = "expired-token";
        String hash = RefreshTokenService.hashToken(rawExpired);
        RefreshToken expired = new RefreshToken(
                user, "family-2", hash, NOW.minusSeconds(5));

        when(repository.findByTokenHash(hash)).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> service.rotate(rawExpired))
                .isInstanceOf(UnauthorizedException.class)
                .hasMessageContaining("expired");
        assertThat(expired.isRevoked()).isTrue();
    }
}
