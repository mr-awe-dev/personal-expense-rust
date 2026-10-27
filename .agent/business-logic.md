# Business Logic — personal-expense

Two sources are distinguished below: **Implemented** (verified in source) and **Specified**
(spec §10 / §5 — rules that the code does not enforce yet).

## Implemented rules

### Accounts and credentials
- Email is normalized with `trim().toLowerCase(Locale.ROOT)` (`UserService.normalizeEmail`);
  the column is `citext`, so lookups are case-insensitive too.
- Password minimum length is **12** (`UserService.MIN_PASSWORD_LENGTH`).
  Enforced in `createUser`, `changePassword`, `setPassword`; also by `@Size(min = 12)` on
  `ChangePasswordRequest.newPassword` and `ResetPasswordRequest.newPassword`.
- Password hashes use **Argon2id** (`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()`).
- Duplicate email → HTTP 409 `CONFLICT` ("Email sudah terdaftar").
- Only one role exists: `owner` (`UserRole.OWNER`; DB enum label `owner`).
- A user with `disabled_at` set cannot log in: `DisabledException` → 401 "Akun dinonaktifkan".
- `userId` is always taken from the security context, never from client input.

### Password recovery (no email server — spec v5 §"Lupa password: reset via CLI", extended 2026-10-26)
- Codes are issued **only** by the server-side CLI (`issue-reset-code <email>`); there is no public
  issue endpoint. 20-char hex, TTL 30 min, single-use, stored as SHA-256 in `password_resets`;
  issuing replaces the previous active code.
- `POST /auth/reset-password` (public + CSRF): normalize code (trim/uppercase) → match by hash among
  the user's active rows. Unknown email / wrong / expired / reused code all produce the same 400
  `INVALID_RESET_CODE` message (no enumeration oracle). Bean-validation on a short password happens
  **before** the code is consumed, so a weak attempt leaves the code usable.
- On success: Argon2id hash replaced, code marked `used_at`, every other code for the user deleted,
  and **all Spring sessions of that user are invalidated** (direct `DELETE FROM SPRING_SESSION`
  by `PRINCIPAL_NAME`) — a stolen old session dies with the reset.
- Attempts are rate-limited like login (`LoginRateLimiter`, action key `reset`).
- Web `/reset-password` page is the UI (`features/auth/reset-password-page.tsx`); on success it
  toasts and redirects to `/masuk`.

### Profile
- Default timezone is `Asia/Jakarta` (`users.timezone` default + `User.timezone` initializer).
- `PATCH /api/v1/me` accepts `timezone`, `dailyLimit`, `displayName`; a null body is a no-op that
  returns the current profile.
- Timezone is validated two ways: `@Pattern` on the record (IANA-like id) and
  `ZoneId.of(...)` in `UserService.validateTimezone` → 400 `INVALID_TIMEZONE` for unknown ids.
- `dailyLimit` must be `>= 0` and `<= 999999999999` (`@Min(0) @Max(999999999999)`); DB check
  `daily_limit >= 0`.
- Blank `displayName` is normalized to `null` (`UserService.updateProfile`).
- Changing the password requires the correct current password → 400 `INVALID_CREDENTIALS`.

### Session
- Session cookie `PET_SESSION`: HttpOnly, SameSite=Lax, Secure by default (`SESSION_COOKIE_SECURE=true`),
  path `/`, 30-day timeout, stored server-side in PostgreSQL (`SPRING_SESSION`).
- Session fixation protection changes the session id on login.
- Logout invalidates the session server-side; the old cookie then yields 401 on `/api/v1/me`.
- Client-side logout (`auth-provider.tsx`): after `POST /auth/logout`, uses
  `queryClient.resetQueries()` (refetches active queries → `/me` 401) + `clearPersistedCache()` —
  **never `queryClient.clear()`**, which destroys queries under mounted observers without
  notification and froze `AuthProvider` on stale "authenticated" data (2026-10-27 bug: login page
  bounced to `/` and the UI stuck showing TodayPage's 401 card). `status` also treats a 401
  `meQuery.error` as anonymous even when stale data is retained by react-query on error.
- CSRF: the `XSRF-TOKEN` cookie (readable by JS) must be echoed in the `X-XSRF-TOKEN` header for
  every unsafe method. The server accepts the raw cookie value (custom
  `SpaCsrfTokenRequestHandler`), not Spring's XOR-masked token.

### Error contract
Uniform body `{ code, message, fieldErrors? }` (`ApiError`).

| Situation | HTTP | `code` |
|---|---|---|
| Not authenticated / bad credentials | 401 | `UNAUTHORIZED` |
| Access denied | 403 | `FORBIDDEN` |
| Bean-validation failure | 400 | `VALIDATION_ERROR` (+ `fieldErrors[]`) |
| Unreadable body / bad type / missing param | 400 | `MALFORMED_REQUEST` |
| Unknown endpoint | 404 | `NOT_FOUND` |
| Duplicate email | 409 | `CONFLICT` |
| Unknown timezone | 400 | `INVALID_TIMEZONE` |
| Short password | 400 | `WEAK_PASSWORD` |
| Wrong current password | 400 | `INVALID_CREDENTIALS` |
| Unhandled exception | 500 | `INTERNAL_ERROR` |

Messages are Indonesian. `server.error.include-message: never` prevents Spring from leaking raw
messages/stack traces.

### Client-side input rules
## Implemented M1 rules (verified against source + tests, 2026-10-23)

- **Categories** (`category/CategoryService.java`): name 1–50 (CLI default `50` via Bean
  Validation), unique per (user, type) case-insensitively (`name_key` = trim+lowercase, duplicate →
  409); PATCH rename rechecks uniqueness excluding itself; DELETE → 409 while referenced by any
  transaction of the user; archive/unarchive via PATCH `{archived}`; archived categories stay out of
  the default list and out of the quick-add chips.
- **Transactions** (`transaction/TransactionService.java`):
  - `PUT /transactions/{id}` idempotent upsert with native SQL
    `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid RETURNING id`; empty result → 404 —
    foreign rows are never touched, retries/undo produce no duplicates.
  - The domain errors: the income without income source → 422 "Pemasukan wajib punya sumber";
    the category is foreign → 404; archived → 422 "Kategori sudah diarsipkan"; the type mismatch →
    422 "Jenis kategori tidak cocok dengan jenis transaksi". PATCH revalidates whenever
    `type`/`categoryId` changes.
  - `PATCH` updates only the provided fields and normalizes `description` (trim, empty allowed).
  - `DELETE` then re-PUT with the same id and payload restores the row (undo path used by the web).
- **List/amounts** (`GET /transactions`): keyset pagination via row-comparison tuples
  `(t.date, t.created_at, t.id)` (date sort), `t.amount`+`id` (amount), `coalesce(c.name,'')+id`
  (category); limit clamped to 1–200 with an extra fetch-ahead row to compute `nextCursor`;
  totals computed per query filter independent of the cursor, `net = income − expense`;
  description search uses escaped ILIKE; `type` comparison via `cast(:type as tx_type)`.
- The web client (`web/src/features/transactions/transaction-form.tsx`) generates UUIDv7 ids
  (`web/src/lib/uuid-v7.ts`) for the quick-add, keeps the form open after a save (FR-QA-01) and
  offers undo for an add (delete action) and after a delete (restore re-PUT).

- `parseAmount` (`web/src/lib/parse-amount.ts`) accepts plain numbers, `25k`, `1,5jt`, `2JT`,
  `1.5m`, `25 000`; rejects anything else (`null`).
- `isValidAmount` requires `1 <= value <= 999_999_999_999` — the same ceiling as the DB check
  `amount > 0 and amount <= 999999999999`.
- Amounts are rounded to whole rupiah (`Math.round`).
- Money is formatted as `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })` with
  zero fraction digits.

## Implemented M2 rules (budget + today, verified against source + tests, 2026-10-24)

- **Budgets** (`budget/BudgetService.java`): one budget per (user, category); `PUT /budgets/{id}`
  is an idempotent upsert — a missing row gets a server-generated UUIDv7. The category must be
  owned (404 "Kategori tidak ditemukan") and of type `EXPENSE` (422 "Budget hanya untuk
  kategori pengeluaran"); income categories can never be budgeted. Amount `>= 0 ≤
  999999999999` (DB check `amount >= 0`), description ≤ 200 chars (normalized with
  `strip()`, default `''`).
- Budgets of archived categories remain listed by `GET /budgets` (flag `categoryArchived`);
  `DELETE /budgets/{id}` → 204 or 404 "Budget tidak ditemukan".
- Budget is advisory only — no code path blocks a transaction because of a budget (spec rule 2).
- **Today** (`today/TodayService.java`, native SQL): `GET /today?date=` returns
  `spentToday` (sum of expense for that date, `closing_id is null`), the user's `dailyLimit`,
  `remaining = limit − spent` (may be negative; omitted when the user has no limit),
  `status = TodayStatus.of(limit, spent)` — usage `< 0.8` → `AMAN`, `<= 1` → `WASPADA`,
  `> 1` → `MELEBIHI`; spent ≤ 0 counts as usage 0 (AMAN); limit ≤ 0 with spent > 0 counts as
  usage 2 (MELEBIHI) — and `categories[]`: daily budgets joined with per-category spent for
  that date (unclosed, expense, `category_id is not null`), each with its own `remaining`.
- Income never consumes the daily limit and monthly budgets never appear in the daily card
  (only `period = 'DAILY'` rows are listed there).
- "Today" defaults to `LocalDate.now(ZoneId.of(user.timezone))` with a UTC fallback for an
  invalid stored zone — spec rule 8. An explicit `date` query param wins; an unparseable
  literal → 400 `MALFORMED_REQUEST`.
- The web edits the daily limit from the Today page via `PATCH /api/v1/me {dailyLimit}`
  (client validation `1..999999999999`, mirroring the `/budgets` style); the API treats a
  `null` field as "no change", so there is no remove-existence UI (0 is a legal zero limit).

## Implemented M4 rules (closing, verified against source + tests, 2026-10-24)

- **Close** (`closing/ClosingService.java`, one DB transaction per spec rule 5): the log row is
  written first (`closings`: `from_date`, `to_date`, `total_income/expense`, `net`, `tx_count`,
  `file_name` = `closing_YYYYMMDD-YYYYMMDD.xlsx`, server UUIDv7), then **every running transaction**
  with this user's `date BETWEEN from AND to` gets `closing_id` attached and is therefore removed
  from all "running" views (`closing_id is null` filters). Zero matching rows → 422 and no log
  row; reversed range → 400 `INVALID_RANGE`.
- **Preview** (`GET /closings/preview`): defaults are the min/max open-transaction dates per side
  (empty side → today in the user's tz; both empty → today/today). Counts income + expense +
  unclosed rows in the range — the same numbers the close will freeze.
- **Reopen** (`POST /closings/:id/reopen` → 204): `closing_id = null` restores only the *rows
  that still exist* (delete-data permanently removed any archived rows), then deletes the log row —
  D28, per user choice; after reopen the `.xlsx` of that period cannot be re-downloaded.
- **Delete data** (`DELETE /closings/:id/data?confirm=HAPUS` → 204): permanent archive-only
  deletion of the attached transactions; the log row stays so totals/export remain available and a
  re-export yields an empty table body with the original totals.
- **Excel export**: `ClosingExcelWriter` builds a POI SXSSF workbook in one `byte[]`, served with a
  UTF-8 `Content-Disposition` attachment; layout = totals header block, 7-column table
  (`Tanggal/Jenis/Kategori/Keterangan/Jumlah/Budget/Selisih`), subtotals per category (income
  columns empty on expense subtotals), spending rates per D26 budget scaling, and a Grand Total
  row; text starting `= + - @ \t \r` gets a `'` prefix (no formula injection).
- History lists every log row (`closedAt desc`); a foreign archive id → 404 "Arsip tidak
  ditemukan" (export/reopen/delete alike).

## Specified but not yet implemented (spec §10 and §5)

1. Net = Income − Expense; Difference positive = good. *(implemented for the transaction list
   totals — `TransactionTotals` — but not yet surfaced as a KPI page).*
2. ~~Budget is optional; transactions are never blocked by budget.~~ **Implemented in M2** —
   budgets live in `budget/`, no transaction code reads them.
3. ~~Income must have a source; transaction type must match category type (composite FK).~~
   **Implemented** in `TransactionService.validateCategory` + `CategoryService.requireUsable`
   (422 `UNPROCESSABLE_ENTITY`), enforced together with the composite FK in the schema.
4. "Running" views only include `closing_id is null` — **Implemented** in all transaction queries,
   in `TodayService`, and in the M3/M4 aggregations.
5. ~~Closing, reopen, permanent delete and restore each run in one DB transaction.~~
   **Implemented** (close is `@Transactional`; reopen/delete-data share the same test class
   `ClosingFlowTest`). Restore ("pulihkan") is intentionally not offered — reopen covers it.
6. ~~Categories in use are archived, never deleted.~~ **Implemented** as DELETE → 409 while in use
   (`CategoryService.delete`) and the UI offers "Arsipkan" instead.
7. Every data query is scoped by `user_id` — **Implemented** for the M1+M2 modules.
8. ~~"Today" follows the user's profile timezone.~~ **Implemented** — `TodayService` resolves
   `LocalDate.now(user.timezone)` (UTC fallback); the quick-add form still uses the browser zone.
9. ~~Idempotent transaction upsert with client-generated UUIDv7 IDs.~~ **Implemented** — native
   upsert SQL in `TransactionService.upsert`; client IDs from `web/src/lib/uuid-v7.ts`.
10. ~~Offline outbox for transactions and inline categories.~~ **Implemented (M5-C)** — see the
    "Outbox offline rules" section below.
11. ~~Login rate limiting (Bucket4j, per IP + per email) with progressive delay.~~ **Implemented
    (M5-B)** — in-memory Bucket4j buckets, `429 RATE_LIMITED` + `Retry-After`; see D30.
12. ~~Percentage shares computed server-side with the largest-remainder method~~ — **Implemented**
    in `SummaryService.sharePercentages` (floors plus largest-remainder bonuses, always summing to
    100; 0 when the total is 0).
13. ~~Excel export from the server with streaming (`closing_YYYYMMDD-YYYYMMDD.xlsx`).~~
    **Implemented** (M4) — POI SXSSF `byte[]` (D28); the spec's "streaming" is satisfied by
    SXSSF's row windows plus a single buffered response.

## Milestone map (spec §11)

- **M0**: repo, Compose, Flyway, security/session/CSRF, CLI user creation, OpenAPI client
  generation, layout/nav, PWA shell, VPS deploy via sslip.io → "bisa login dari HP". — *done*.
- **M1**: categories + quick-add + transaction list (edit/delete/undo, idempotent upsert). — **Done
  on 2026-10-23** (API + web UI + tests, see `task-history.md`).
- **M2**: budgeting + "Hari Ini" page. — **Done on 2026-10-24** (`budget/` + `today/` API, Budget-/
  Today-Flow tests, web Today page + budget chips in Kategori; see `task-history.md`).
- **M3**: summary & dashboard with SQL aggregation. — **Done on 2026-10-24** (`summary/` API +
  web Summary page; see `task-history.md`).
- **M4**: closing + Excel export + reopen. — **Done on 2026-10-24** (`closing/` API + Excel +
  settings archive section web; see `task-history.md`).
- **M5**: offline outbox, encrypted backup (`backup.json` + merge import), rate limit login,
  restore drill. — **Done on 2026-10-24**: API `export/` + `auth/LoginRateLimiter`, web outbox +
  regeneration + "Cadangan & Data" + "Sinkronisasi Offline" cards, and a real Compose drill
  (fresh `age` backup → restore into `restore_drill`, guard refusal verified). See
  `task-history.md`.

## Outbox offline rules (M5-C)

Implemented by `web/src/lib/outbox.ts` + `web/src/app/outbox-sync-provider.tsx`:

- Attempts flow: submit → server call; on `NetworkError` only, the mutation is queued instead of
  failing (`tx-create`/`tx-edit` for the form, `tx-delete` for row deletes in transaksi + Today).
  The row is then placed into the react-query cache optimistically with `pendingSync` and rendered
  with the "Belum tersinkron" badge.
- `id` of a queued transaction create is the client UUIDv7 already used for the PUT path, so the
  later flush keeps the same id (upsert stays idempotent). Queued deletes of unsynced rows reuse
  the same id; the ordered flush guarantees the create already ran, and a server `404` on delete is
  counted as done.
- Flush process: strict `createdAt` order, one request at a time; `NetworkError`/`>=500`/`429` stop
  the run (entries stay, retried later); other `ApiError`s drop the entry (bad data cannot wedge
  the queue) and continue. After at least one sent entry, all queries are invalidated.
- Inline category offline: queue `category-create` first, then the transaction without a
  `categoryId` but with `categoryName` — at flush time the created id is remembered and back-filled
  before the transaction PUT. While queued, the form appends a dashed "pending" chip with the
  category name, and the optimistic row shows that name.
- Triggers: browser `online` event, focus/visibility-change, and a 60 s interval. Status (count,
  lastSyncedAt, syncing) is shared via `subscribeOutbox`/`useSyncExternalStore`; the "Sinkronisasi
  Offline" card in Pengaturan shows it with "Sinkronkan sekarang" and a destructive
  "Kosongkan antrean" (ConfirmDialog) clearing `pet:outbox`.
- Everything else stays online-only per spec — budgets, category management (delete/archive), the
  closing flow, profile change, backup create/import fail with the offline toast when offline.

## Client-side rules from the 2026-10-24 visual re-skin (D32–D34)

These live in the web client only; the API and spec v5 are untouched.

- **Dashboard balance change** (`features/summary/summary-page.tsx`): the pill % beside the month
  label = expense change vs the previous equal-length period; the badge beside the value =
  **Total Balance (net) change** vs that period — both from a second `useSummary` over
  `previousRange()` (`lib/periods.ts`). Negative → red badge, positive → mint badge ([EKSTENSI]
  §10).
- **Spending chart** = the `trend` series of the selected period, min–max normalized
  (`lib/series.ts`); the §9.1 anchor curve is mock-only (`src/mocks/`).
- **Insights** (`features/insights/rules.ts`, D33): headline = largest ±≥5% swing in
  `expenseByCategory` current vs previous period (rise/fall); detail = summed budget overspend
  (`remaining < 0`) or a generic line; suggestions ≤4, derived from over-budget categories,
  near-limit (≥80%), the rise swing, a missing daily limit, or the top share — never hardcoded,
  never dependent on an external AI service.
- **Goals** (D34): `goalPercent = saved / target` clamped 0–100 (never the doc's example numbers);
  persisted per-device in `localStorage['pet.goals.v1']` — not in `backup.json`, no API yet.
