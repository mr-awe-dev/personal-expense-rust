# Project Overview — personal-expense

## Purpose

Personal Expense Tracker: a mobile-first PWA for recording daily expenses/income in Indonesian
Rupiah, plus a Spring Boot API and PostgreSQL backend. Single account today (role `owner`), designed
for multi-user later.

Source of truth for intent: `docs/Functional_Specification_Personal_Expense_Tracker_v5_SpringBoot.md`
(spec v5). The code implements **M0–M5** (all milestones; M5 completed on 2026-10-24).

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
| Budgets per expense category (CRUD + chips in Kategori) | Implemented (M2) | `api/src/main/java/com/fastwork/expense/budget/`, `web/src/features/budgets/budget-dialog.tsx` |
| "Hari Ini": daily limit status + daily-budget breakdown + today's transactions | Implemented (M2) | `api/src/main/java/com/fastwork/expense/today/`, `web/src/features/today/today-page.tsx` |
| Summary/dashboard (SQL aggregation) | Implemented (M3) | `api/src/main/java/com/fastwork/expense/summary/`, `web/src/features/summary/summary-page.tsx` |
| AI Insights (rule-derived, client-side) | Implemented (re-skin 2026-10-24, D33) | `web/src/features/insights/` (`/insights`) |
| Goals (client-side localStorage [EKSTENSI]) | Implemented (re-skin 2026-10-24, D34) | `web/src/features/goals/`, `web/src/lib/goals-store.ts` (`/goals`) |
| Closing + Excel export + reopen + delete-data | Implemented (M4) | `api/src/main/java/com/fastwork/expense/closing/`, `web/src/features/settings/closing-section.tsx`, `web/src/lib/download-closing.ts` |
| `backup.json` export + merge import (idempotent) | Implemented (M5-A) | `api/src/main/java/com/fastwork/expense/export/`, `web/src/features/settings/backup-section.tsx` |
| Login rate limiting (per-IP + per-email + progressive delay) | Implemented (M5-B) | `api/src/main/java/com/fastwork/expense/auth/LoginRateLimiter.java`, `auth/AuthService.java` |
| Offline outbox (transactions + inline categories) with optimistic UI | Implemented (M5-C) | `web/src/lib/outbox.ts`, `web/src/app/outbox-sync-provider.tsx`, `web/src/features/settings/outbox-section.tsx` |
| Encrypted backup pipeline + restore drill | Implemented (infra; drilled 2026-10-24) | `infra/scripts/{backup.sh,backup-loop.sh,restore.sh}`, `infra/docker/backup.Dockerfile` — fresh dump → decrypt+restore verified into `restore_drill` |

`Ringkasan` is a real page since M3 (`web/src/features/summary/summary-page.tsx`);
`Hari Ini`, `Transaksi` and `Kategori` are real pages since M2.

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
9. **Budgets (M2)** — from Kategori, expense rows open the budget dialog (period
   DAILY/MONTHLY, amount, optional description); one budget per category; delete comes with
   an undo that re-PUTs the previous payload; archived categories keep their budgets.
10. **"Hari Ini" (M2)** — the daily-limit card shows the remaining allowance, a progress bar and
    the AMAN/WASPADA/MELEBIHI status (used < 80% / ≤ 100% / > 100%); without a limit it shows
    today's total plus a "Atur batas harian" dialog that PATCHes `/me`; below are the daily
    budgets (spent/limit/remaining per category) and today's running transactions with
    edit/delete/undo.
11. **Cadangan & data (M5-A)** — "Unduh backup.json" writes a full v1 briefcase; "Impor" merges a
    chosen file idempotently (same-name categories reused, no data deleted) after a count preview.
12. **Sinkronisasi offline (M5-C)** — transaction add/edit/delete and inline category creation keep
    working offline; attempts are queued in `pet:outbox` and replayed in order when the connection
    returns; queued rows show "Belum tersinkron"; the Pengaturan card exposes sync-now/clear.

## Milestones

Spec §11 defines M0–M5. **All are done** (M5 completed on 2026-10-24: backup.json/import, rate
limiting, offline outbox, and a real restore drill — see `task-history.md`).

## Language / locale

All user-facing strings are Indonesian and centralized in `web/src/lib/strings.ts`.
Money formatting uses `Intl.NumberFormat('id-ID', { currency: 'IDR' })` (`web/src/lib/format.ts`).
