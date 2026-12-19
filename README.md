# Task Manager

A secure, full-stack personal task manager built with **React (Vite + TypeScript + Tailwind CSS)**, **Spring Boot 3 (Java 21, Maven)**, and **MySQL 8.0**.

## Architecture

- **Browser (React SPA):** same-origin `/api/*` requests (`frontend/`). Dev server proxies `/api` to `http://127.0.0.1:8080`.
- **Spring Boot 3 API (`backend/`):** stateless JWT access cookie (15 min) + opaque refresh cookie (SHA-256 hashed in DB, rotated per use with family-wide reuse detection), `HttpOnly`, `Secure`, `SameSite=Strict` cookies, SPA cookie-based CSRF (`XSRF-TOKEN` / `X-XSRF-TOKEN`), Argon2id passwords, IP + email rate limiting, RFC 9457 `ProblemDetail` errors, optimistic locking (`@Version`), and `404` on cross-user task access.
- **MySQL 8.0 (`db/` & Flyway):** `app_runtime` (DML only) for the running app; `app_migrator` (DDL + DML) for Flyway migrations `V1`–`V3`.

## Project layout

```text
.
├── backend/                  Spring Boot 3 API (Java 21, Maven, Flyway V1–V3)
├── frontend/                 React 19 SPA (Vite 6, TypeScript strict, Tailwind CSS v4, Vitest)
├── e2e/                      Playwright E2E tests (auth lifecycle + cross-user 404 isolation)
├── db/scripts/               Least-privilege user setup & schema verification script
├── docs/
│   ├── decisions.md          Recorded architecture decisions
│   ├── threat-model.md       Assets, trust boundaries, STRIDE table, residual risks
│   └── verification-evidence.md  Exact verification status and run commands
├── docker-compose.yml        Local MySQL 8.0 bound to 127.0.0.1:3306
└── .env.example              Required environment variables template
```

## Prerequisites

- **Java 21** and **Maven 3.9+** (to compile, test, and run `backend/`)
- **Node.js 20+** and **npm** (to run, test, and build `frontend/` and `e2e/`)
- **MySQL 8.0** (either via **Docker Compose** or a local MySQL 8 installation)

## 1. Environment setup

Copy `.env.example` to `.env` and replace every placeholder value (never commit `.env`):

```bash
cp .env.example .env
```

Generate a 48-byte base64 `JWT_SECRET`:
- **Bash / Git Bash:** `openssl rand -base64 48`
- **PowerShell:** `[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))`

| Variable | Description | Default |
|---|---|---|
| `MYSQL_ROOT_PASSWORD` | Root password (Docker init & `verify-schema.sh`) | — |
| `MYSQL_APP_PASSWORD` | Password for `app_runtime` (DML only) | — |
| `MYSQL_MIGRATOR_PASSWORD` | Password for `app_migrator` (Flyway DDL) | — |
| `JWT_SECRET` | Base64-encoded secret, **>= 32 decoded bytes** | — |
| `COOKIE_SECURE` | Set `false` **only** for local HTTP dev (`http://127.0.0.1`) | `true` |
| `FLYWAY_BASELINE_ON_MIGRATE` | Set `true` once only if migrations were applied manually | `false` |

## 2. Database setup

### Option A: Docker Compose (recommended)
```bash
docker compose up -d
```
This starts MySQL 8.0 on `127.0.0.1:3306` and runs `db/scripts/create-db-users.sh` to create `app_runtime` and `app_migrator`.

### Option B: Local MySQL 8.0 (no Docker)
Create the `taskmanager` database and least-privilege users matching `.env`:
```sql
CREATE DATABASE IF NOT EXISTS taskmanager CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'app_runtime'@'localhost' IDENTIFIED BY '<MYSQL_APP_PASSWORD>';
CREATE USER IF NOT EXISTS 'app_runtime'@'127.0.0.1' IDENTIFIED BY '<MYSQL_APP_PASSWORD>';
CREATE USER IF NOT EXISTS 'app_migrator'@'localhost' IDENTIFIED BY '<MYSQL_MIGRATOR_PASSWORD>';
CREATE USER IF NOT EXISTS 'app_migrator'@'127.0.0.1' IDENTIFIED BY '<MYSQL_MIGRATOR_PASSWORD>';
GRANT SELECT, INSERT, UPDATE, DELETE ON taskmanager.* TO 'app_runtime'@'localhost', 'app_runtime'@'127.0.0.1';
GRANT CREATE, ALTER, DROP, INDEX, REFERENCES, SELECT, INSERT, UPDATE, DELETE ON taskmanager.* TO 'app_migrator'@'localhost', 'app_migrator'@'127.0.0.1';
FLUSH PRIVILEGES;
```

After migrations are applied (by Flyway on backend startup, or manually from `backend/src/main/resources/db/migration/`), verify constraints and grants:
```bash
export MYSQL_ROOT_PASSWORD='<root-password>'
export MYSQL_APP_PASSWORD='<app-password>'
sh db/scripts/verify-schema.sh
```
Expected result: `== 13 passed, 0 failed`.

## 3. Run the backend

Export the variables from `.env` (and set `COOKIE_SECURE=false` for local HTTP), then run:
```bash
cd backend
mvn spring-boot:run
```
API listens on `http://127.0.0.1:8080`. Health check: `GET /actuator/health`.

## 4. Run the frontend

```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173`. Requests to `/api/*` are proxied to the backend at `http://127.0.0.1:8080`.

## 5. Checks & tests

| Area | Command |
|---|---|
| Backend unit + integration tests | `mvn -f backend/pom.xml verify` *(requires Maven + Docker for Testcontainers)* |
| Frontend type-check | `npm --prefix frontend run typecheck` |
| Frontend unit & component tests | `npm --prefix frontend test` |
| Frontend production build | `npm --prefix frontend run build` |
| Frontend dependency audit | `npm --prefix frontend audit` |
| E2E tests (Playwright) | `cd e2e && npm install && npx playwright install chromium && npm run test:e2e` |

Full status and evidence are tracked in [docs/verification-evidence.md](docs/verification-evidence.md).

## 6. Known risks & limitations (v1)

- **Access token TTL after logout (up to 15 min):** Stateless HS256 JWTs remain valid until expiry; the refresh token family is revoked immediately on logout.
- **Registration email enumeration:** `POST /api/auth/register` returns `409 Conflict` for duplicate emails.
- **In-memory login rate limiter:** Per-instance only; replace with a shared store (e.g., Redis) before scaling horizontally.
- **Pending Maven/Docker verification:** `mvn verify`, backend dependency scanning, Playwright E2E, and OWASP ZAP baseline scan must be run in an environment with Maven and Docker installed.
- **Local dev passwords:** Never reuse or commit local test passwords; rotate before any shared or production deployment.

See [docs/threat-model.md](docs/threat-model.md) for the full STRIDE analysis and [docs/decisions.md](docs/decisions.md) for accepted design decisions.
