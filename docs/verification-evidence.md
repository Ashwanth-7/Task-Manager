# Verification Evidence

**Last updated:** 2026-12-19

| Phase | Check | Command | Status | Result / Reason |
|---|---|---|---|---|
| 0 — Scaffold | Repo layout, `.gitignore`, `.env.example`, `docker-compose.yml` | Manual / existing files | **Done** | Present in workspace (note: folder has no `.git` history). |
| 1 — Database | Migrations `V1`–`V3` & least-privilege grants | `sh db/scripts/verify-schema.sh` | **PASS** | `== 13 passed, 0 failed` on local MySQL 8. |
| 2 — Backend auth | Compile & unit tests (`JwtServiceTest`, `LoginRateLimiterTest`, `RefreshTokenServiceTest`, `AuthServiceTest`) | `mvn -f backend/pom.xml test` | **PASS** | Compiled 35 main + 7 test files; 13/13 auth & security unit tests passed (`BUILD SUCCESS`). |
| 2 — Backend auth | Integration test (`AuthIntegrationTest`: rotation, reuse detection, CSRF) | `mvn -f backend/pom.xml test` | **Skipped / Not verified** | Skipped (`disabledWithoutDocker = true`); Docker is not installed. |
| 3 — Backend tasks | Unit tests (`TaskServiceTest`) | `mvn -f backend/pom.xml test` | **PASS** | 5/5 task unit tests passed (`BUILD SUCCESS`). |
| 3 — Backend tasks | Integration test (`TaskIntegrationTest`: cross-user `404`, `409` conflict) | `mvn -f backend/pom.xml test` | **Skipped / Not verified** | Skipped (`disabledWithoutDocker = true`); Docker is not installed. |
| 4 — Frontend | TypeScript strict check | `npm --prefix frontend run typecheck` | **PASS** | `tsc -b --noEmit` exited with code 0. |
| 4 — Frontend | Unit & component tests | `npm --prefix frontend test` | **PASS** | 3/3 test files, 14/14 tests passed (`vitest 5.1.2`). |
| 4 — Frontend | Production build | `npm --prefix frontend run build` | **PASS** | Built `dist/` cleanly in 909ms. |
| 4 — Frontend | Manual responsive check | Browser DevTools | **Not verified** | Requires manual visual check on mobile/tablet/desktop viewports. |
| 5 — Security | Frontend dependency audit | `npm --prefix frontend audit` | **PASS** | `found 0 vulnerabilities` after upgrading `vitest` to `^5.1.2`. |
| 5 — Security | Static secret & SAST scan | PowerShell `Select-String` across source files | **PASS** | 0 hits for unsafe DOM APIs, `localStorage`/`sessionStorage`, keys, or passwords. |
| 5 — Security | Threat model | [threat-model.md](threat-model.md) | **Done** | Assets, trust boundaries, STRIDE table, residual risks documented. |
| 5 — Security | Backend dependency audit (OWASP / Snyk) | Maven plugin / CLI | **Blocked / Not verified** | Maven is not installed here. |
| 6 — Verification | Playwright E2E (`register -> login -> CRUD -> logout` + cross-user `404`) | `npm --prefix e2e run test:e2e` | **Not verified** | Test suite written in `e2e/`; requires running backend + frontend + Playwright browsers. |
| 6 — Verification | OWASP ZAP baseline scan | See command below | **Not verified** | Requires running application and Docker. |

## How to run Phase 6 checks locally

### 1. Playwright E2E
With MySQL, the Spring Boot backend (`http://127.0.0.1:8080`), and the Vite frontend (`http://127.0.0.1:5173`) running:
```bash
cd e2e
npm install
npx playwright install chromium
npm run test:e2e
```
*(Set `E2E_BASE_URL` if running against a different URL, e.g. `http://127.0.0.1:8080` when Spring serves the built SPA.)*

### 2. OWASP ZAP baseline scan
With Docker running and the app accessible at `http://host.docker.internal:8080`:
```bash
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable \
  zap-baseline.py -t http://host.docker.internal:8080
```
Record any findings and triage them alongside [threat-model.md](threat-model.md).
