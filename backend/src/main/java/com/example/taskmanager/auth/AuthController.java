package com.example.taskmanager.auth;

import com.example.taskmanager.common.UnauthorizedException;
import com.example.taskmanager.security.AuthCookieService;
import com.example.taskmanager.security.JwtService.AuthenticatedUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthCookieService authCookieService;

    public AuthController(AuthService authService, AuthCookieService authCookieService) {
        this.authService = authService;
        this.authCookieService = authCookieService;
    }

    @PostMapping("/register")
    public ResponseEntity<UserResponse> register(@Valid @RequestBody RegisterRequest request) {
        UserResponse created = authService.register(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/login")
    public ResponseEntity<UserResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest
    ) {
        AuthService.AuthResult result = authService.login(request, servletRequest.getRemoteAddr());
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE,
                        authCookieService.createAccessCookie(result.accessToken()).toString())
                .header(HttpHeaders.SET_COOKIE,
                        authCookieService.createRefreshCookie(result.refreshToken()).toString())
                .body(result.user());
    }

    @PostMapping("/refresh")
    public ResponseEntity<Void> refresh(HttpServletRequest servletRequest) {
        String rawRefreshToken = authCookieService.extractRefreshToken(servletRequest)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token."));
        try {
            AuthService.TokenPair pair = authService.refresh(rawRefreshToken);
            return ResponseEntity.noContent()
                    .header(HttpHeaders.SET_COOKIE,
                            authCookieService.createAccessCookie(pair.accessToken()).toString())
                    .header(HttpHeaders.SET_COOKIE,
                            authCookieService.createRefreshCookie(pair.refreshToken()).toString())
                    .build();
        } catch (UnauthorizedException ex) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .header(HttpHeaders.SET_COOKIE, authCookieService.clearAccessCookie().toString())
                    .header(HttpHeaders.SET_COOKIE, authCookieService.clearRefreshCookie().toString())
                    .build();
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest servletRequest) {
        authCookieService.extractRefreshToken(servletRequest)
                .ifPresent(authService::logout);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, authCookieService.clearAccessCookie().toString())
                .header(HttpHeaders.SET_COOKIE, authCookieService.clearRefreshCookie().toString())
                .build();
    }

    @GetMapping("/me")
    public ResponseEntity<UserResponse> me(@AuthenticationPrincipal AuthenticatedUser principal) {
        if (principal == null) {
            throw new UnauthorizedException("Authentication required.");
        }
        return ResponseEntity.ok(authService.getCurrentUser(principal.id()));
    }
}
