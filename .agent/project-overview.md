# Project Overview — personal-expense

## Purpose

Personal Expense Tracker: a mobile-first PWA for recording daily expenses/income in Indonesian
Rupiah, plus a Spring Boot API and PostgreSQL backend. Single account today (role `owner`), designed
for multi-user later.

Source of truth for intent: `docs/Functional_Specification_Personal_Expense_Tracker_v5_SpringBoot.md`
(spec v5). That document describes the **target** product; the code currently implements **M0 only**
(secure login from a phone).

## Users

One owner user, created only via CLI (`create-user`). No public signup (spec §4).
Primary device: phone; laptop is secondary through the same responsive layout.

## Feature status (verified against code)

| Area | Status | Evidence |
|---|---|---|
| Repo layout, Docker Compose, Flyway | Implemented | `infra/docker-compose.yml`, `api/src/main/resources/db/migration/` |
| Spring Security + session + CSRF | Implemented | `api/src/main/java/com/fastwork/expense/config/SecurityConfig.java` |
| CLI user creation | Implemented | `api/src/main/java/com/fastwork/expense/cli/CliCommandRunner.java` |
| OpenAPI contract + generated TS client | Implemented | `docs/openapi.json`, `web/src/api/generated/` |
| PWA shell, layout, bottom nav | Implemented | `web/src/app/`, `web/vite.config.ts`, `web/src/components/layout/app-shell.tsx` |
| Login / logout / profile / change password | Implemented | `api/src/main/java/com/fastwork/expense/auth/AuthController.java`, `api/src/main/java/com/fastwork/expense/user/UserController.java` |
| Categories, transactions, budgets, closing, summary, export | **Not implemented** | Only `users` has a JPA entity; spec §7 lists endpoints that do not exist |
| Quick-add, offline outbox, rate limit, Excel export | **Not implemented** | No outbox code, no Bucket4j in `api/pom.xml`, no POI in `api/pom.xml` |

Web pages `Hari Ini`, `Transaksi`, `Ringkasan` are explicit placeholders
(`web/src/features/today/today-page.tsx`, `web/src/features/transactions/transactions-page.tsx`,
`web/src/features/summary/summary-page.tsx`) that point to milestones M1–M3 in `web/src/lib/strings.ts`.

## Major workflows (implemented)

1. **Login** — SPA posts `/api/v1/auth/login` with email+password; server verifies Argon2id hash,
   creates a `PET_SESSION` JDBC session, issues the `XSRF-TOKEN` cookie; SPA invalidates the `me`
   query and routes to `/`.
2. **Read profile** — `GET /api/v1/me` powers `AuthProvider` status (`loading` / `authenticated` /
   `anonymous`) and the Settings page.
3. **Update profile** — `PATCH /api/v1/me` (timezone, daily limit, display name).
4. **Change password** — `POST /api/v1/auth/change-password` (requires current password).
5. **Logout** — `POST /api/v1/auth/logout`; SPA clears the query cache and the persisted IndexedDB cache.

## Milestones

Spec §11 defines M0–M5. **M0 is the current state**; M1 (quick-add + transactions) is next.

## Language / locale

All user-facing strings are Indonesian and centralized in `web/src/lib/strings.ts`.
Money formatting uses `Intl.NumberFormat('id-ID', { currency: 'IDR' })` (`web/src/lib/format.ts`).
