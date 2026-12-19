# Threat Model — Task Manager (v1)

**Last updated:** 2026-12-19

## 1. Assets
- User credentials (Argon2id password hashes in `users.password_hash`).
- Session tokens (short-lived HS256 access JWT, opaque refresh tokens stored as SHA-256 hashes in `refresh_tokens`).
- User task data (`tasks`: title, description, status, due date).
- Application secrets (`JWT_SECRET`, `MYSQL_APP_PASSWORD`, `MYSQL_MIGRATOR_PASSWORD`, `MYSQL_ROOT_PASSWORD`).

## 2. Trust Boundaries
1. **Browser (untrusted)** ↔ **Spring Boot API (`/api/*`, same-origin)** over HTTPS.
2. **Spring Boot API (runtime)** ↔ **MySQL 8.0 (`app_runtime`, DML only)**.
3. **Flyway (startup/migration)** ↔ **MySQL 8.0 (`app_migrator`, DDL + DML)**.

## 3. Threats & Mitigations (STRIDE)

| Category | Threat | Mitigation | Status |
|---|---|---|---|
| **Spoofing** | Theft of tokens via XSS (`localStorage`) | Access JWT and refresh token are stored in `HttpOnly`, `Secure`, `SameSite=Strict` cookies; never accessible to JS. | Implemented |
| **Spoofing** | Stolen refresh token replayed | Opaque tokens stored as SHA-256 hashes, rotated on every use; presenting a revoked token revokes the entire `family_id`. | Implemented (unit + IT written; IT pending Docker/Maven) |
| **Spoofing** | Brute-force / credential stuffing | Argon2id password hashing, 12–128 char policy, IP + IP/email rate limiter (`429`), DB-backed account lockout (`locked_until`). | Implemented |
| **Tampering** | CSRF on cookie-authenticated mutations | `CookieCsrfTokenRepository.withHttpOnlyFalse()` with `SpaCsrfTokenRequestHandler` (`X-XSRF-TOKEN` header) + `SameSite=Strict` cookies. | Implemented |
| **Tampering** | SQL injection | Spring Data JPA parameterized queries; allowlisted sort fields (`createdAt`, `dueDate`, `title`). | Implemented |
| **Tampering** | Lost updates / race conditions on tasks | Optimistic locking via `@Version` column and required `version` field in `PATCH` (`409 Conflict`). | Implemented |
| **Tampering** | Excessive DB privileges compromised | `app_runtime` has DML only (`SELECT, INSERT, UPDATE, DELETE`); cannot `DROP`, `ALTER`, `CREATE`, or `CREATE USER`. | Verified (13/13 on MySQL 8) |
| **Information Disclosure** | Cross-user task access (IDOR) | Every task query filters by authenticated `user_id`; non-owned tasks return `404 Not Found` (never `403`). | Implemented (unit + IT written; IT pending Docker/Maven) |
| **Information Disclosure** | Stack traces / secrets in API errors or logs | RFC 9457 `ProblemDetail` responses with `include-stacktrace: never`; redacted `toString()` on auth DTOs and `JwtProperties`. | Implemented |
| **Information Disclosure** | Clickjacking, MIME sniffing, referrer leak | CSP (`default-src 'self'`, `frame-ancestors 'none'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, HSTS. | Implemented |
| **Information Disclosure** | Timing-based email enumeration on login | Generic error message (`Invalid email or password.`) and dummy password verification when user email does not exist. | Implemented |
| **Denial of Service** | Unbounded paging / payload abuse | Page size clamped to `1..100`; DTO `@Size` limits matching DB column lengths; login rate limiting. | Implemented |

## 4. Accepted Residual Risks (v1)
1. **Access token validity window after logout (up to 15 min):** Stateless HS256 access JWTs cannot be immediately revoked server-side without a denylist. Accepted for v1; refresh token family is revoked immediately on logout so no new access tokens can be issued. Shorten `JWT_ACCESS_TTL` if tighter revocation is required.
2. **Registration reveals existing emails:** `POST /api/auth/register` returns `409 Conflict` when an email already exists. Accepted for v1; email verification flow is a future enhancement.
3. **In-memory login rate limiter:** `LoginRateLimiter` is per-instance. Sufficient for single-node v1; move to Redis/shared store before running multiple backend replicas.
4. **Local dev password reuse:** Any placeholder/shared password used in local MySQL testing must be rotated before deployment.

## 5. Phase 5 Verification Summary
- **Frontend dependency audit (`npm --prefix frontend audit`):** **0 vulnerabilities** after upgrading `vitest` to `^5.1.2`.
- **Static secret & SAST scan (source files):** 0 hits for `dangerouslySetInnerHTML`, `innerHTML`, `eval(`, `localStorage`, `sessionStorage`, private keys, or local passwords.
- **Backend dependency audit (OWASP Dependency-Check / Snyk) & SAST:** **Not verified** (Maven not installed in this environment).
- **HTTP security header check & OWASP ZAP baseline scan:** **Not verified** (requires running backend in Phase 6).
