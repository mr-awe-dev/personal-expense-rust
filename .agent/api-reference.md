# API Reference — personal-expense

Base path `/api/v1`. JSON in / JSON out. The live contract is `docs/openapi.json` (generated);
this page documents the currently implemented subset.

## Endpoints (implemented)

| Method | Path | Auth | Request | Success | Source |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/login` | public | `LoginRequest` | 200 `LoginResponse` | `auth/AuthController.java:34` |
| `POST` | `/api/v1/auth/logout` | public* | – | 200 (empty) | `auth/AuthController.java:43` |
| `POST` | `/api/v1/auth/change-password` | session | `ChangePasswordRequest` | 204 | `auth/AuthController.java:49` |
| `POST` | `/api/v1/auth/forgot-password` | public | `ForgotPasswordRequest {email}` | 204 generik (union of "kirim OTP" / "email tak terdaftar") | `auth/AuthController.java:57` |
| `POST` | `/api/v1/auth/reset-password` | public | `ResetPasswordRequest {email, code(8 digit), newPassword(min 12)}` | 204 | `auth/AuthController.java:68` |
| `GET` | `/api/v1/me` | session | – | 200 `Me` | `user/UserController.java:26` |
| `PATCH` | `/api/v1/me` | session | `UpdateMeRequest` (body optional) | 200 `Me` | `user/UserController.java:31` |
| `GET` | `/api/v1/categories` | session | `type` (`EXPENSE\|INCOME`), `includeArchived` (bool, default false) | 200 `Category[]` (sorted createdAt then id asc) | `category/CategoryController.java:39` |
| `POST` | `/api/v1/categories` | session | `CreateCategoryRequest` | 201 `Category` | `category/CategoryController.java:51` |
| `PATCH` | `/api/v1/categories/{id}` | session | `UpdateCategoryRequest` (body optional) | 200 `Category` | `category/CategoryController.java:60` |
| `DELETE` | `/api/v1/categories/{id}` | session | – | 204; 409 when used by transactions | `category/CategoryController.java:73` |
| `GET` | `/api/v1/transactions` | session | `from`, `to` (ISO date), `type`, `categoryId`, `q` (ILIKE escape), `sort` (`DATE_DESC` default, `DATE_ASC`, `AMOUNT_*`, `CATEGORY_*`), `cursor` (opaque Base64url), `limit` (1–200, default 50) | 200 `TransactionPage` (keyset; totals always reflect the filter without the cursor) | `transaction/TransactionController.java:39` |
| `PUT` | `/api/v1/transactions/{id}` | session | `UpsertTransactionRequest` (idempotent, id may be client-generated) | 200 `Transaction` | `transaction/TransactionController.java:57` |
| `PATCH` | `/api/v1/transactions/{id}` | session | `UpdateTransactionRequest` (partial) | 200 `Transaction` | `transaction/TransactionController.java:66` |
| `DELETE` | `/api/v1/transactions/{id}` | session | – | 204; undo = PUT the same id again | `transaction/TransactionController.java:74` |
| `GET` | `/api/v1/budgets` | session | – | 200 `Budget[]` (joined with category name/type/archived, sorted by category name asc) | `budget/BudgetController.java:32` |
| `PUT` | `/api/v1/budgets/{categoryId}` | session | `UpsertBudgetRequest` (idempotent upsert) | 200 `Budget` | `budget/BudgetController.java:40` |
| `DELETE` | `/api/v1/budgets/{categoryId}` | session | – | 204 | `budget/BudgetController.java:48` |
| `GET` | `/api/v1/today` | session | `date` (ISO, optional; default = today in the user's timezone) | 200 `Today` | `today/TodayController.java:22` |
| `GET` | `/api/v1/summary` | session | `from`, `to` (ISO, both optional; default = first-of-month..today in the user's tz) | 200 `SummaryResponse` | `summary/SummaryController.java` |
| `GET` | `/api/v1/summary/table` | session | `from`, `to` (optional), `limit` (1..5000, default 2000) | 200 `SummaryTableResponse` | `summary/SummaryController.java` |
| `GET` | `/api/v1/closings` | session | – | 200 `ClosingRecord[]` (sorted closedAt desc, then id desc) | `closing/ClosingController.java` |
| `GET` | `/api/v1/closings/preview` | session | `from`, `to` (both optional; default = per-side min/max open-transaction date, falling back to today when a side is empty — sample from the user's tz on 2026-10-24: `2026-08-24/2026-10-24`) | 200 `ClosingPreview`; reversed range → 400 `INVALID_RANGE` | `closing/ClosingController.java` |
| `POST` | `/api/v1/closings` | session | `ClosePeriodRequest { from, to }` (required) | 201 `ClosingRecord`; zero transactions in range → 422 "Tidak ada transaksi untuk rentang ini" | `closing/ClosingController.java` |
| `GET` | `/api/v1/closings/{id}/export.xlsx` | session | – | 200 `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` (POI SXSSF byte[]) | `closing/ClosingController.java` |
| `POST` | `/api/v1/closings/{id}/reopen` | session | – | 204; logs out of period and deletes the log row (D28) | `closing/ClosingController.java` |
| `DELETE` | `/api/v1/closings/{id}/data` | session | `confirm` query (`HAPUS`, required) | 204; wrong/missing confirm → 400 `CONFIRM_MISMATCH` (missing param → `MALFORMED_REQUEST`); log row kept | `closing/ClosingController.java:59` |
| `GET` | `/api/v1/export/backup.json` | session | – | 200 `BackupFile` (v1 JSON, `Content-Disposition: attachment; filename=backup_YYYYMMDD.json`) | `export/ExportController.java` |
| `POST` | `/api/v1/import` | session | `BackupFile` body (same version 1 shape; >10 MiB → 413) | 200 `ImportResult` { categories, transactions, budgets, closings }; malformed JSON → 400 `MALFORMED_REQUEST` | `export/ExportController.java` |
| `POST` | `/api/v1/receipts/scan` | session | multipart `file` (image ≤10 MB; `app.receipt.max-image-bytes`) | 200 `ReceiptScanResponse` { amount?, date?, description?, confidence, ocrText? (hanya saat `app.receipt.debug-return-ocr-text=true`) } — OCR via Tesseract CLI (5.3.4 di image noble); **best-of dua pass**: teks asli vs teks hasil pra-pemrosesan (scale+grayscale+stretch), parser memilih confidence tertinggi — pra-pemrosesan tidak pernah bisa merugikan; image NOT persisted; empty/non-image → 400 `INVALID_IMAGE`; OCR fail/blank text → 422 `RECEIPT_UNREADABLE`; extractor down → 503 `OCR_UNAVAILABLE`; >12 MB part → 413 `PAYLOAD_TOO_LARGE` | `receipt/ReceiptScanController.java` |
| `GET` | `/api/v1/health` | public | – | 200 `{"status":"UP"}` | `ops/OpsController.java:17` |
| `POST` | `/api/v1/passkey/register/options` | session + CSRF | – | 200 JSON mentah `{"publicKey": PublicKeyCredentialCreationOptions}` (challenge disimpan di sesi server) | `passkey/PasskeyController.java:42` |
| `POST` | `/api/v1/passkey/register` | session + CSRF | JSON mentah hasil `navigator.credentials.create` (format webauthn-json — **bukan string**; `@RequestBody String` dibaca StringHttpMessageConverter apa adanya) | 201 `Passkey`; 400 `PASSKEY_INCOMPLETE` / `PASSKEY_VERIFY_FAILED`; 409 bila credentialId sudah terdaftar | `passkey/PasskeyController.java:50` |
| `GET` | `/api/v1/passkey` | session | – | 200 `Passkey[]` (createdAt asc) | `passkey/PasskeyController.java:59` |
| `DELETE` | `/api/v1/passkey/{id}` | session | – | 204; passkey asing/tak dikenal → 404 | `passkey/PasskeyController.java:65` |
| `POST` | `/api/v1/passkey/login/options` | public + CSRF | – | 200 JSON mentah `{"publicKey": PublicKeyCredentialRequestOptions}` (discoverable — tanpa email) | `passkey/PasskeyController.java:72` |
| `POST` | `/api/v1/passkey/login` | public, **CSRF-exempt**, rate limit per-IP `passkey-login` | JSON mentah hasil `navigator.credentials.get` (webauthn-json) | 200 `LoginResponse` — buat sesi + cookie seperti login biasa | `passkey/PasskeyController.java:79` |

\* `/auth/logout` is not in the `permitAll` list, so it requires a session in practice; an
unauthenticated call returns 401.

Additional public endpoints (not under `/api/v1`): `/actuator/health`, `/v3/api-docs`,
`/swagger-ui.html` — see `SecurityConfig.filterChain` (`api/src/main/java/com/fastwork/expense/config/SecurityConfig.java:122-135`).
In the `prod` profile springdoc is disabled entirely (`application-prod.yml`).

## Schemas

```
LoginRequest      { email: string (≤254, not blank), password: string (≤200, not blank) }
LoginResponse     { user: Me }
Me                { id: uuid, email, displayName?, timezone, dailyLimit?, role: "OWNER", createdAt? }
UpdateMeRequest   { timezone?: string (≤64, IANA pattern), dailyLimit?: long (0..999999999999),
                    displayName?: string (≤80) }
ChangePasswordRequest { currentPassword: string (not blank, ≤200),
                         newPassword: string (not blank, 12..200) }
Category          { id: uuid, type: "EXPENSE"|"INCOME", name (1–50), archived: bool, createdAt { id, userId ... } }
CreateCategoryRequest { type: "EXPENSE"|"INCOME" (required), name: string (not blank, ≤50) }
UpdateCategoryRequest { name?: string (≤50), archived?: boolean }
Transaction       { id: uuid, date: yyyy-MM-dd, type, categoryId?, categoryName? (denormalized name),
                    description? (≤200), amount (1..999999999999), createdAt, updatedAt }
UpsertTransactionRequest { date, type, categoryId?, description?, amount (1..999999999999) }
UpdateTransactionRequest { date?, type?, categoryId?, description?, amount? }
TransactionPage   { items: Transaction[], nextCursor? ( Base64url "…|…|id" ), totals }
TransactionTotals { income, expense, net }   # net = income − expense
Budget            { id: uuid, categoryId, categoryName?, categoryType?, categoryArchived?,
                    period: "DAILY"|"MONTHLY", amount (0..999999999999), description? (≤200),
                    createdAt, updatedAt }
UpsertBudgetRequest { period: "DAILY"|"MONTHLY" (required), amount (0..999999999999, required),
                      description? (≤200) }
Today             { date: yyyy-MM-dd, dailyLimit?, spentToday, remaining?, status?: "AMAN"|"WASPADA"|"MELEBIHI",
                    categories: TodayCategory[] }   # remaining/status omitted when the user has no daily limit
TodayCategory     { categoryId, categoryName?, categoryArchived?, limitAmount, spent, remaining }
SummaryResponse   { from, to, kpi: SummaryKpi, incomeBySource: CategoryShare[],
                    expenseByCategory: CategoryShare[], budgetVsActual: BudgetActualRow[], trend: TrendPoint[] }
SummaryKpi        { totalIncome, totalExpense, net, savingsRate }   # savingsRate = null when totalIncome <= 0
CategoryShare     { categoryId?, categoryName?, categoryArchived?, amount, share }   # categoryName null = expense without a category; share sums to 100 (largest remainder)
BudgetActualRow   { categoryId?, categoryName, categoryArchived, period: "DAILY"|"MONTHLY", budgetAmount, spent, remaining }   # DAILY budgets are scaled by the days in the range
TrendPoint        { date: yyyy-MM-dd, expense }   # zero-filled for days with no expense
SummaryTableResponse { from, to, groups: TableGroup[], totals: { income, expense, net }, truncated: boolean }
TableGroup        { categoryId?, categoryName?, type: "EXPENSE"|"INCOME", rows: TableRow[], subtotal, budgetAmount?, difference? }   # budget/difference only for EXPENSE groups with a budget
TableRow          { id, date, type, categoryId?, categoryName?, description?, amount }
ClosingPreview    { from, to, txCount, totalIncome, totalExpense, net }
ClosePeriodRequest { from: yyyy-MM-dd (required), to: yyyy-MM-dd (required) }
ClosingRecord     { id, periodStart (yyyy-MM-dd), periodEnd (yyyy-MM-dd), totalIncome, totalExpense,
                    net, txCount, fileName?, closedAt? }
BackupFile        { version:1, exportedAt?, profile?: BackupProfile { displayName?, timezone?, dailyLimit? },
                    categories?: BackupCategory[], transactions?: BackupTransaction[],
                    budgets?: BackupBudget[], closings?: BackupClosing[] }   # each row mirrors its table row incl. createdAt/updatedAt & userId-stripped ids
ImportResult      { categories, transactions, budgets, closings }   # counts of rows written by this run
```

`ClosingRecord.fileName` is `closing_YYYYMMDD-YYYYMMDD.xlsx`; a foreign `id` for export/reopen/
delete-data → 404 "Arsip tidak ditemukan".

`Today.categories` lists only **daily** budgets plus that day's per-category spent; `users`
without any daily limit still get `spentToday` and the `categories` block. When the daily limit
exists, `remaining = dailyLimit − spentToday` (it may be negative when over budget).

`Me.role` is serialized as the Java enum name `OWNER` (uppercase) even though the DB label is
`owner`. The same applies to `Category.type` and `Transaction.type` (`EXPENSE`/`INCOME`).

## Category semantics

- Uniqueness per user per type case-insensitive on `trim().lowercase()` (`name_key` column).
- A duplicate name → 409 `CONFLICT` (`"Kategori \"x\" sudah ada"` / `"Sumber pemasukan \"x\""`).
- `DELETE` is rejected with 409 while the category is referenced by a transaction
  (`TransactionRepository.existsByCategoryIdAndUserId`).
- Archived categories remain in history and stay in lists only when `includeArchived=true`.

## Transaction semantics

- `PUT` upsert is a native SQL `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid` that
  `RETURNING id`; an empty result → 404, so foreign rows are never touched and re-sending the same
  payload is a no-op (retry/undo-safe).
- Income requires a source: `categoryId == null && type==INCOME` → 422 `UNPROCESSABLE_ENTITY`.
- Category for a new/changed transaction must exist & be owned (404), not archived (422) and have a
  matching type (422).
- Invalid cursor → 400 `INVALID_CURSOR`.
- The expenses without category is allowed (spec FR-QA-04).
- Keyset pagination compared as a tuple: `DATE_DESC` uses `(date, created_at, id) < (:k…)` etc.;
  cursors are Base64url-encoded `"-joined|"` parts.

## Budget & Today semantics (M2)

- `PUT /budgets/{categoryId}` requires a category owned by the caller and of type `EXPENSE`;
  otherwise 404 "Kategori tidak ditemukan" / 422 "Budget hanya untuk kategori pengeluaran".
  One row per (user, category); a re-PUT updates the same row (server-generated UUIDv7 on
  create). Archived categories keep budgets and remain visible via the `categoryArchived` flag.
- `GET /today` uses `LocalDate.now(ZoneId.of(user.timezone))` by default (UTC fallback for an
  invalid stored zone) — an unparseable `date` literal → 400 `MALFORMED_REQUEST`.
- Status thresholds: usage = spentToday / dailyLimit; `< 0.8 → AMAN`, `<= 1 → WASPADA`,
  `> 1 → MELEBIHI`. Spent ≤ 0 → usage 0 (AMAN); limit ≤ 0 with spent > 0 → usage 2 (MELEBIHI).
- Every count excludes closed transactions (`closing_id is null`) and income.

## Summary semantics (M3)

Implemented in `summary/SummaryService.java` (all aggregation in native `JdbcClient` SQL; single
user scoping everywhere):

- Window default: `from` = first-of-month and `to` = today in `ZoneId.of(user.timezone)`
  (UTC fallback). `from.isAfter(to)` - 400 `INVALID_RANGE` "Rentang tanggal tidak valid"; a date
  literal that cannot parse - 400 `MALFORMED_REQUEST` (bean validation).
- `savingsRate = round(net*100/income)`, **null when income <= 0** (no division by zero).
- Shares (income and expense): largest remainder, so `share` always sums to 100; 0 when the total
  is 0. An expense without a category appears once with `categoryName = null`.
- Budget vs actual includes **archived** categories; MONTHLY budgets are compared directly,
  DAILY budgets are scaled by `days-in-range = to - from + 1`.
- Trend: GROUP BY over days in the range, zero-filled client-side into `TrendPoint`.
- Table: groups are ordered `type EXPENSE first, then INCOME, name asc nulls first`
  (an expense without a category leads). `limit` (1..5000, default 2000) caps **detail rows only**;
  subtotals and totals are always exact (`truncated` = total detail rows exceeded the limit).
- Closed transactions are excluded from every figure (same `closing_id is null` rule).

## Closing semantics (M4)

Implemented in `closing/ClosingService.java` (+ `ClosingExcelWriter.java` for the workbook):

- `POST /closings` runs one DB transaction: insert the `closings` log row (`from_date`, `to_date`,
  totals, `tx_count`, `file_name` = `closing_YYYYMMDD-YYYYMMDD.xlsx`, server UUIDv7 id) and then
  attach `closing_id` to every transaction with `date BETWEEN from AND to AND closing_id IS NULL`
  — the `txCount` in the response matches the rows actually attached. `from > to` → 400
  `INVALID_RANGE`; zero attached rows → 422 and no log row is written.
- Export rows: one row per transaction ordered `date asc, created_at asc, id asc`; per-category
  subtotal rows (expense categories first, then income, name asc) and a Grand Total row. Subtotal
  `Budget` uses the same scaling as the M3 summary (DAILY × days-in-range, MONTHLY direct); the
  grand row sums the `Budget`/`Selisih` columns. Text beginning with `= + - @ \t \r` is prefixed
  with `'` inside `ClosingExcelWriter` (formula-injection guard); dates render `dd/mm/yyyy`, money
  renders `#,##0`; fetch happens with a plain cookie/credentials `fetch` in
  `web/src/lib/download-closing.ts`.
- Reopen and delete-data only touch rows whose `closing_id` points at the caller's own log — a
  foreign id is a plain 404 (no existence leak). Reopen (`closing_id = null` + delete log) does not
  restore any transaction data other than the join; the archived rows are still gone after
  delete-data, while export keeps replying 200 with the original totals.

## Backup & import semantics (M5-A)

Implemented in `export/ExportService.java` / `ImportService.java`:

- `GET /export/backup.json` writes one `BackupFile` v1: `version:1`, `exportedAt` (Instant), plus
  `profile` (`displayName`, `timezone`, `dailyLimit`), `categories` (archive flags kept), `transactions`
  (with `closingId` when closed), `budgets`, `closings` — each ordered `created_at asc, id asc`
  (closings: `closed_at asc`), so the file is byte-stable modulo timestamps.
- `POST /import` is **merge-idempotent** (D29): profile fields override only when present; a category
  matching an existing `(type, name_key)` is reused (existing row updated when the backup carries a
  newer state) and later rows are re-pointed to it — the counters (`categories`, `transactions`,
  `budgets`, `closings`) report only rows actually inserted/updated per run, so re-importing the same
  file a second time yields `categories:0` etc. Unknown/foreign references fail safe: a transaction
  whose id belongs to another user → 422 ("ID transaksi sudah dipakai data lain"); a closing id
  already taken by another user → 422; `version != 1` → 422; body > 10 MiB → 413; malformed JSON → 400
  `MALFORMED_REQUEST`. Everything runs in **one transaction** (a broken row rolls back the whole
  import — covered by `importRollsBackFullyOnBrokenRow`).

## Login rate limiting (M5-B)

`auth/LoginRateLimiter.java`, invoked from `AuthService.login` before authentication and from
`PasswordResetService.consume` (action `reset`). Per-email/window buckets and delay state are keyed
`email#action` (action-aware overloads; two-arg calls default to `login`), so reset spam cannot lock
login and vice versa; the per-IP 20/min bucket is shared. Over-limit messages read
"Terlalu banyak percobaan <login|reset> untuk email ini. Coba lagi nanti."

- Per remote IP (with `server.forward-headers-strategy: framework`, `getRemoteAddr()` respects
  `X-Forwarded-For` behind Caddy): 20 attempts/minute → 429 with `Retry-After: 60`.
- Per normalized email: 5 attempts per fixed 15-minute window (`Bandwidth.refillIntervally`), then
  429 with `Retry-After` = ceil of the nanos to the next refill.
- Progressive delay after failures for that email: 0.5 s × 2^n capped at 8 s (response
  `429 RATE_LIMITED` + `Retry-After` in seconds, min 1); **resets on success**. The delay applies to
  any next attempt (correct password included) until the window passes.
- Over-limit responses: 400-style body `{"code":"RATE_LIMITED","message":"..."}` with HTTP 429.
- Config (`application.yml`, env-tunable): `app.rate-limit.enabled` (`RATE_LIMIT_ENABLED`),
  `ip-requests-per-minute` (`RATE_LIMIT_IP_PER_MINUTE`, 20), `email-requests-per-window`
  (`RATE_LIMIT_EMAIL_PER_WINDOW`, 5), `delay-base-ms` (`RATE_LIMIT_DELAY_BASE_MS`, 500),
  `delay-max-ms` (`RATE_LIMIT_DELAY_MAX_MS`, 8000). Disabled in `application-test.yml`; tests enable
  it via `@SpringBootTest(properties=…)`.

## Password reset via OTP email (Brevo — supersedes CLI-only flow, 2026-11-06)

- **Issue step 1 (email):** `POST /api/v1/auth/forgot-password` {email} → selalu 204 generik (anti
  enumerasi): email terdaftar menerima **OTP 8 digit numerik** (`SecureRandom.nextInt(90_000_000) +
  10_000_000`, `auth/PasswordResetService.java`) via Brevo HTTP API (`POST
  https://api.brevo.com/v3/smtp/email`, header `api-key`); unknown email hanya di-log (email
  dimask + clientIp, tanpa kirim). Kode disimpan sebagai SHA-256 hash, TTL 30 menit, single-use
  (kode baru menghapus kode sebelumnya). Rate limit bucket `"reset"` per (IP, email).
- **Issue (CLI darurat):** `docker compose run --rm api --spring.profiles.active=cli
  issue-reset-code <email>` — generator & penyimpanan identik (`issueForUser`), kini juga 8 digit.
- **Consume (step 2):** `POST /api/v1/auth/reset-password` {email, code, newPassword} — public
  endpoint but CSRF-required (same as login). `normalizeCode` dijalankan pada kode, dibandingkan
  lewat SHA-256 hash di `password_resets`. Success → 204: Argon2id hash updated, the used code
  kept with `used_at` (all other codes for the user deleted), **all Spring sessions of that
  `principal_name` are deleted** (JDBC delete on `SPRING_SESSION`, attributes cascade).
- **Errors:** unknown email (step 1) selalu 204; wrong/expired/reused code → generic
  400 `INVALID_RESET_CODE` "Kode pemulihan tidak valid atau sudah kedaluwarsa" (anti user
  enumeration); short `newPassword` → 400 `VALIDATION_ERROR` dan **tidak** mengonsumsi kode;
  email nonaktif (`app.email.enabled=false` atau kirim gagal) → step 1 balas 503
  `SERVICE_UNAVAILABLE` dan kode **tidak** disimpan (baris reset ter-rollback).
- **Web:** `/reset-password` 2 langkah (`web/src/features/auth/reset-password-page.tsx`, gaya
  mockup login): langkah 1 email + "Kirim kode", langkah 2 kode (tracking lebar, `maxLength 8`,
  `autoComplete="one-time-code"`) + password baru + konfirmasi; aksi "Kirim ulang kode" dan
  "Gunakan email lain"; CLI block (resetHowTo/resetCliCommand) dihapus dari UI.

## Observability & correlation (D38, 2026-10-26)

- Every API response carries `X-Request-Id`. A valid inbound header (`[A-Za-z0-9_-]{1,64}`) is
  preserved end-to-end; anything else is replaced with a generated 32-hex id (never echoed raw).
- `prod` profile emits one JSON object per log line (UTC `timestamp`, `level`, `logger_name`,
  `thread_name`, `message`, MDC `requestId`/`userId`, marker fields like `operation`/`durationMs`
  for slow ops, `monolith_module` from the logger-name segment, `exception` stacktrace).
  `userId` is populated only from the authenticated session. Other profiles log plain text.
- No trace headers (`traceparent`) are consumed or produced — no Micrometer Tracing in the stack.

## Receipt parsing — koreksi silang aritmatika (2026-10-26)

`ReceiptParser` memvalidasi total terhadap aritmetika internal struk (kasus nyata: Tesseract
membaca "Grand Total : 69.300" sebagai 69.900 — confusi digit 3↔9 pada font thermal tebal):

- Baris dikumpulkan berlabel: **subtotal** (`sub\s*total` — tidak lagi ikut max kandidat total),
  **fee** (`pb1|pb2|ppn|pajak|service|charge|tax|vat|administrasi`), **payment non-tunai**
  (`qris|debit|credit|ovo|gopay|go-pay|shopeepay|dana|linkaja`), dan flag **diskon**.
- Setelah `amount` terpilih: `sum = subtotal + Σfee` (hanya bila tidak ada baris diskon).
  `amount` dikoreksi ke `sum` bila sum terkoroborasi baris payment ATAU berbeda tepat satu digit
  dengan amount (`digitSimilar`); jika tidak ada korelasi sum, baris payment yang beda-satu-digit
  dari amount tetap bisa mengoreksi. `validated` (sum==amount / payment==amount) menaikkan
  confidence +10.
- Mismatch >1 digit tidak pernah disentuh (bisa jadi memang tip/layanan sungguhan).
- Keterbatasan yang diterima: misread sistematis pada ≥2 baris yang saling konsisten
  (mis. subtotal & grand total sama-sama "…008") lolos dari koreksi — mayoritas bukti mendukung.

## Passkey (WebAuthn) — 2026-10-31

- **Flag:** `app.webauthn.enabled` ← env `WEBAUTHN_ENABLED`, **default `false`**; `requireEnabled()`
  di `PasskeyService` melempar 404 `NOT_FOUND` "Fitur passkey tidak aktif" untuk semua endpoint di
  atas (frontend menyembunyikan kartu/tombol pada 404).
- Yubico `webauthn-server-core` 2.10.1 (`WebAuthnServer.java`): challenge/registration/assertion
  request disimpan sebagai JSON di HTTP session (kunci `SESSION_KEY_REGISTRATION` /
  `SESSION_KEY_ASSERTION`), stateless di luar itu.
- Opsi: `party.startRegistration(...)` memakai `residentKey=REQUIRED` + `userVerification=PREFERRED`
  → passkey discoverable, login sekali-tap tanpa email; respons = `toCredentialsCreateJson()` /
  `toCredentialsGetJson()` (bungkus `{"publicKey": ...}`).
- Verifikasi: `PublicKeyCredential.parseRegistrationResponseJson` / `parseAssertionResponseJson`
  (format webauthn-json persis — lihat `api/src/test/.../passkey/FakeAuthenticator.java` sebagai
  fixture); gagal → 400 `PASSKEY_VERIFY_FAILED`; `finishAssertion` menaikkan counter (anti-replay).
- `/passkey/login` dibebaskan dari CSRF (`SecurityConfig` `ignoringRequestMatchers`, alasan sama
  dengan `/auth/login`: assertion datang dari konteks browser yang belum punya token di header);
  endpoint options tetap butuh CSRF (anonim aman — cookie `XSRF-TOKEN` sudah diterbitkan
  `CsrfCookieFilter` pada request pertama seperti `GET /me`).
- Rate limit login passkey: bucket per-IP, aksi `passkey-login` (`LoginRateLimiter`).
- Kontrak OpenAPI untuk body register/login berupa `type: string` (akibat `@RequestBody String`) —
  **tidak boleh** di-`JSON.stringify` dua kali; `web/src/lib/webauthn.ts` mengirim objek lewat
  `request()` langsung (lihat "Client consumption").

## Authentication & CSRF

- Cookie session `PET_SESSION` (HttpOnly, SameSite=Lax, Secure by default, 30-day timeout).
- CSRF cookie `XSRF-TOKEN` (not HttpOnly). Unsafe methods must send the **raw** cookie value in the
  header `X-XSRF-TOKEN` — see `config/SpaCsrfTokenRequestHandler`.
- `GET`/`HEAD`/`OPTIONS`/`TRACE` do not need the CSRF header (client side:
  `web/src/api/mutator.ts` `SAFE_METHODS`).
- Missing/expired session → 401 `{"code":"UNAUTHORIZED","message":"Tidak terautentikasi"}`.
- Forbidden → 403 `{"code":"FORBIDDEN","message":"Akses ditolak"}`.

## Error format

```json
{ "code": "VALIDATION_ERROR", "message": "Data tidak valid",
  "fieldErrors": [ { "field": "email", "message": "..." } ] }
```

`fieldErrors` is omitted when empty (Jackson `default-property-inclusion: non_null`).
Codes in use: `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `MALFORMED_REQUEST`, `NOT_FOUND`,
`CONFLICT`, `UNPROCESSABLE_ENTITY`, `INVALID_CURSOR`, `INVALID_TIMEZONE`, `INVALID_EMAIL`,
`WEAK_PASSWORD`, `INVALID_CREDENTIALS`, `INVALID_RESET_CODE`, `INTERNAL_ERROR`, plus the HTTP status
name for `ErrorResponseException`/`ResponseStatusException`.

Handler: `api/src/main/java/com/fastwork/expense/common/GlobalExceptionHandler.java`.

## Contract generation & drift protection

- Regenerate the contract: `mvn verify` inside `api/` (test `contract/OpenApiExportTest`, Spring
  profile `openapi`) → writes `docs/openapi.json` (the `servers` block is stripped for determinism).
- Regenerate the web client: `pnpm --filter @pet/web api:generate` (Orval, reads
  `../docs/openapi.json`) → writes `web/src/api/generated/`.
- Regenerated on 2026-10-24 for M4. The ordinal suffixes shift whenever a path is added
  alphabetically before an existing one — names after the `closings` pass:
  - **closings: `list`, `close`, `reopen`, `exportXlsx`, `preview`, `deleteData`** (new)
  - categories: `list1`, `create`, `update1`, `delete2` — `useList1({ type?, includeArchived? })`,
    keys `getList1QueryKey`
  - transactions: `list2`, `upsert`, `update`, `_delete` — `useList2(params)`,
    models `List2Params`/`List2Sort`/`List2Type`, key `getList2QueryKey`
  - budgets: `list3`, `upsert1`, `delete1` — `useList3()`, key `getList3QueryKey`
    (**sejak regen passkey 2026-10-31: `list4` / `useList4` / `getList4QueryKey`**)
  - today: `today` (GET only); summary: `summary`, `table` (unchanged)
  - **M5 additions (2026-10-24):** `exportBackupJson()` and `importData(payload)` (models
    `BackupFile`/`BackupProfile`/`BackupCategory`/`BackupTransaction`/`BackupBudget`/`BackupClosing`/
    `ImportResult`) — no existing `list*` name shifted this time.
  - **Passkey regen (2026-10-31):** endpoint `/passkey*` menyeret ordinal — auth login →
    `login1` (+`useLogin1`, URL `getLogin1Url`), budgets `list3` → `list4`; fungsi passkey =
    `register`, `registerOptions`, `login` (passkey — bukan auth!), `loginOptions`,
    `list3`/`useList3`/`getList3QueryKey` (list passkey), `delete3`/`useDelete3`, model `Passkey`.
    Konsumen yang digeser (`auth-provider.tsx`, `categories-page.tsx`, `budget-dialog.tsx`,
    `closing-section.tsx`) sudah disesuaikan sebelum commit.
  The M2→M3→M4 regens renumbered `list`/`list1`/`list2`/`list3` three times (the M2-era mapping
  was categories = `list`, transactions = `list1`, budgets = `list2`). Orval also leaves stray
  exports (`listParams`, `listType`, stale `list1Sort`) in `web/src/api/generated/` — harmless,
  unused. Always re-check the import aliases in the feature files after `api:generate`
  (an M2 slip, importing `delete1` for the category delete, was caught before commit).

## Specified but not yet implemented (spec §5.9/§10/§11)

Remaining: none of the §11 M5 endpoints (`/export/backup.json`, `/import`) — **both are implemented
now**. Still specified-but-unimplemented: the full encrypted-`provider` cloud backup list + restore
listing UI and the server-side outbox push notification stay out of scope (spec §11 wording was
satisfied by the export/import merge + web outbox instead).

## Client consumption

- Generated functions: `web/src/api/generated/pet.ts` (`login1` (auth), `logout`, `changePassword`, `me`,
  `updateMe`, `health`, the category/budget/transaction/today/summary functions above, plus `use*` hooks
  and `get*QueryKey` helpers).
- Passkey (2026-10-31): ceromoni & serialisasi ada di `web/src/lib/webauthn.ts`; ops
  `registerOptions()`/`loginOptions()` dipakai apa adanya (tipe `string`, runtime object
  `{"publicKey": ...}` — dinormalisasi `parseCreationOptions`/`parseRequestOptions`), tetapi body
  POST register/login **tidak** lewat generated `register`/`login` (mereka `JSON.stringify(string)`
  = encode dobel, server membaca raw → 400) melainkan `request()` + `getRegisterUrl()`/`getLoginUrl()`.
  Alur UI: `AuthContext.loginWithPasskey()` (auth-provider), tombol di `login-page.tsx`,
  `settings/passkey-section.tsx` (daftar/tambah/hapus).
- Binary downloads are not routed through `petMutator`: the XLSX export is fetched with a plain
  `fetch` (`credentials: 'include'`) in `web/src/lib/download-closing.ts`, because the generated
  `exportXlsx` helper does not return a usable blob under the JSON mutator.
- All requests go through `petMutator` (`web/src/api/mutator.ts`), which adds the CSRF header,
  sends cookies, and converts failures to `ApiError` (with `status`, `code`, `fieldErrors`) or
  `NetworkError`.
- Mutations are always wrapped in arrow functions so the optional second `RequestInit` parameter of
  the generated functions is not misread as a `MutationFunctionContext` argument.
- `API_BASE_URL` = `VITE_API_BASE_URL` or `''` (same-origin). In dev, Vite proxies `/api` to
  `PET_API_TARGET` (default `http://localhost:8080`).
