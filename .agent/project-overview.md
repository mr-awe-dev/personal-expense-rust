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
| Categories & income sources CRUD | Implemented (M1) | `api/src/main/java/com/fastwork/expense/category/`, `web/src/features/categories/categories-page.tsx` |
| Transactions: list/totals, add/edit/delete with undo, idempotent upsert | Implemented (M1) | `api/src/main/java/com/fastwork/expense/transaction/`, `web/src/features/transactions/` |
| Budgets, closing, summary, export | **Not implemented** | Spec §7 lists endpoints that do not exist |
| Offline outbox, rate limit, Excel export | **Not implemented** | No outbox code, no Bucket4j in `api/pom.xml`, no POI in `api/pom.xml` |

Web pages `Hari Ini` and `Ringkasan` remain placeholders
(`web/src/features/today/today-page.tsx`, `web/src/features/summary/summary-page.tsx`).
`Transaksi` and `Kategori` are real pages since M1.

## Major workflows (implemented)

1. **Login** — SPA posts `/api/v1/auth/login` with email+password; server verifies Argon2id hash,
   creates a `PET_SESSION` JDBC session, issues the `XSRF-TOKEN` cookie; SPA invalidates the `me`
   query and routes to `/`.
2. **Read profile** — `GET /api/v1/me` powers `AuthProvider` status (`loading` / `authenticated` /
   `anonymous`) and the Settings page.
3. **Update profile** — `PATCH /api/v1/me` (timezone, daily limit, display name).
4. **Change password** — `POST /api/v1/auth/change-password` (requires current password).
5. **Logout** — `POST /api/v1/auth/logout`; SPA clears the query cache and the persisted IndexedDB cache.
6. **Quick-add (M1)** — FAB → `/transaksi?add=1` opens the form; the client generates a UUIDv7 id
   and `PUT /transactions/{id}` upserts idempotently; the form stays open for consecutive entries;
   an added transaction can be undone (delete) right after saving.
7. **Transaction list (M1)** — filters (type/from/to/q), six sorts, totals, keyset "Muat lagi";
   rows can be edited (same form) or deleted with undo (re-PUT restore).
8. **Categories (M1)** — grouped Expense/Income-source sections, inline create, rename, archive,
   delete blocked with 409 while referenced.

## Milestones

Spec §11 defines M0–M5. **M0 and M1 are done** (M1 completed on 2026-10-23, see
`business-logic.md`); M2 (budgets + daily-limit alerts) is next.

## Language / locale

All user-facing strings are Indonesian and centralized in `web/src/lib/strings.ts`.
Money formatting uses `Intl.NumberFormat('id-ID', { currency: 'IDR' })` (`web/src/lib/format.ts`).
