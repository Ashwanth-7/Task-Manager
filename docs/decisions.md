# Architecture Decisions

## 2026-12-19 — Token transport: HttpOnly, Secure, SameSite=Strict cookies
- **Decision:** Access JWT (15 min) and opaque refresh token (stored server-side as SHA-256 hash, rotated per use) are transported in `HttpOnly`, `Secure`, `SameSite=Strict` cookies.
- **Reason:** Prevents XSS from reading tokens out of JavaScript (`localStorage`/`sessionStorage`). Paired with Spring Security cookie-based CSRF protection (`XSRF-TOKEN` cookie echoed in `X-XSRF-TOKEN` header) and same-origin `/api/*` routing.
- **Status:** Accepted.

## 2026-12-19 — Backend build tool: Maven with Maven Wrapper
- **Decision:** Use Maven (`pom.xml`) with Maven Wrapper (`mvnw` / `mvnw.cmd`).
- **Reason:** Matches the existing repository plan and Spring Boot standard tooling. The wrapper ensures consistent Maven versions across developer machines.
- **Status:** Accepted.

## 2026-12-19 — Start with Phase 4 (Frontend) before Phase 2 (Backend auth)
- **Decision:** Build and verify the React frontend first using mocked API responses while Maven Central / backend compilation is unavailable in this environment.
- **Reason:** Frontend can be type-checked, unit-tested, and built immediately with Node/npm.
- **Status:** Accepted.
