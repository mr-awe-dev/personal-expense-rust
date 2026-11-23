# Decisions — personal-expense

Status values: **Active** (in force), **Accepted** (decided, not yet implemented), **Deferred**
(postponed), **Superseded**.

The authoritative decision list is spec §12; this file records the technical decisions that are
visible in the code, with rationale and trade-offs.

## Active

### D1 — Server-side session cookie, no JWT
Session cookie `PET_SESSION` (HttpOnly, Secure, SameSite=Lax) persisted in PostgreSQL via Spring
Session JDBC, 30-day sliding expiry.
*Rationale:* avoids token exfiltration through XSS; keeps "log out this device" simple.
*Trade-off:* requires a database round trip per request and a session table.

### D2 — Argon2id password hashing
`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()` plus BouncyCastle.
*Rationale:* memory-hard hash; Spring Security's recommended default.
*Trade-off:* extra dependency and higher CPU cost at login; password minimum length is 12.

### D3 — CSRF via cookie + custom header handler
`CookieCsrfTokenRepository.withHttpOnlyFalse()` and `config/SpaCsrfTokenRequestHandler` accept the
**raw** cookie value in `X-XSRF-TOKEN`.
*Rationale:* SPA clients can read the cookie and echo it; Spring's default `Xor` handler would
require the masked token and would not match.
*Trade-off:* the cookie is JS-readable by design.

### D4 — Code-first OpenAPI + generated client, with CI drift gates
springdoc → `docs/openapi.json` → Orval → `web/src/api/generated/**`; CI fails if either side
drifts.
*Rationale:* one contract, no manual client code, no silent mismatch.
*Trade-off:* the contract must be regenerated and committed whenever an endpoint changes.

### D5 — All calculation logic on the server
Only two client-side concerns are allowed: amount parsing (`25k`, `1,5jt`) and `Intl` formatting —
both unit-tested.
*Rationale:* avoids duplicated business logic between client and server; the client only displays.

### D6 — Mobile-first PWA with a bottom nav and FAB
Layout defined at 360–430 px; larger screens only change the grid.
*Rationale:* primary use case is quick expense entry from a phone (spec §1, P0).
*Trade-off:* the desktop experience is deliberately secondary.

### D7 — Custom JDBC types for `citext` and PostgreSQL enums
`config/PostgresOpaqueTextJdbcType` binds parameters with `Types.OTHER`.
*Rationale:* the PostgreSQL driver reports these columns as `Types.OTHER`; Hibernate maps `String`
to `varchar`, which would make `citext` comparisons case-sensitive and would be rejected for enum
columns.
*Trade-off:* an extra, non-standard mapping layer that must be maintained.

### D8 — `citext` + normalized email
`users.email` is `citext` **and** emails are trimmed/lowercased in `UserService.normalizeEmail`.
*Rationale:* defence in depth for case-insensitive lookups.

### D9 — UUIDv7 for primary keys
`common/UuidV7` builds RFC 9562 v7 UUIDs (timestamp-ordered).
*Rationale:* time-ordered indexes and the option for client-generated, idempotent transaction IDs
(spec §6).
*Trade-off:* hand-rolled implementation rather than a library.

### D10 — Secrets via environment variables only
`infra/.env` (gitignored), no credentials in the repository; the age private key lives in
`infra/backups/` (gitignored).
*Rationale:* spec §8 requires secrets outside the repo; encrypted off-box backups.

### D11 — Encrypted, scheduled backups with a guarded restore
`pg_dump` → `age` → optional `rclone`; retention 14 days; `restore.sh` refuses to target the live
database without `ALLOW_DESTRUCTIVE_RESTORE=1`.
*Rationale:* the database holds the only copy of the financial data.

### D12 — Strict, type-checked TypeScript and a11y linting
`strict` + `noUncheckedIndexedAccess`, `typescript-eslint` type-checked rules,
`eslint-plugin-jsx-a11y`, `no-floating-promises`.
*Rationale:* spec §8 quality bar; catch null-safety and a11y regressions early.

### D13 — Bundle-size budget enforced in the build
`web/scripts/check-bundle-size.mjs` fails when the initial JS exceeds 150 kB gzip (spec §8).
*Rationale:* performance target on mid-range phones over a 4G connection.
*Measured:* 122.6 kB gzip initial JS at the time of onboarding.

### D14 — Business logic and UI text in Indonesian
All messages, labels and API error text are Indonesian; `web/src/lib/strings.ts` is the single
source of UI copy.
*Rationale:* the app's user base; spec §8 localization requirement.

## Accepted but not implemented

### D15 — No public registration; accounts created via CLI
`--spring.profiles.active=cli create-user <email>`.
*Rationale:* one user today; avoids exposing signup (spec §4).

### D16 — One role (`owner`), schema ready for multi-user
Every data table carries `user_id`; `user_role` is a PG enum that can gain values.
*Rationale:* spec §4 — designed for later multi-user without a migration.

### D17 — Idempotent, client-generated transaction IDs
`PUT /transactions/{id}` with `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid
RETURNING id` (`transaction/TransactionService.java`). The web generates UUIDv7 ids
(`web/src/lib/uuid-v7.ts`) and undo-after-delete re-PUTs the same id.
*Rationale:* offline retries must not duplicate rows, and one user's id must never overwrite
another's. **Implemented and tested in M1 (2026-10-23).**

### D18 — Closing is an archive, not a delete
`transactions.closing_id` is set; data stays and can be exported or reopened.
*Rationale:* spec §5.7 and decision O6.

### D23 — Budget upsert is server-keyed; one budget per (user, category) (M2)
`PUT /budgets/{categoryId}` re-uses the existing row (missing → server UUIDv7); the category must
be an owned EXPENSE category (404/422 otherwise). Budget undo-after-delete re-PUTs the previous
payload, mirroring the transaction undo.
*Rationale:* the spec key (§6: `unique (user_id, category_id)`) makes "upsert by category" the
natural HTTP shape; no client ID knowledge is needed since budgets are never offline-queued.
*Status:* **Implemented and tested in M2 (2026-10-24).**

### D24 — The Today card reads only daily budgets; "today" is the user's timezone (M2)
`GET /today` defaults to `LocalDate.now(ZoneId.of(user.timezone))` (UTC fallback) and joins only
`period = 'DAILY'` budgets with that day's unclosed expense per category. Status thresholds live in
`TodayStatus.of`: `< 0.8 → AMAN`, `<= 1 → WASPADA`, `> 1 → MELEBIHI`.
*Rationale:* spec §5.4/§10.9; the client must not duplicate the arithmetic (D5).
*Trade-off:* daily budgets only; monthly ones surfaced later via the M3 summary (D25/D26).
*Status:* **Implemented and tested in M2 (2026-10-24).**

### D25 — The M3 charts are hand-rolled SVG; period math is native Intl/integers
`web/src/features/summary/charts.tsx` renders the Donut (stroke-dasharray arcs) and the TrendChart
(bars + a dashed daily-limit line) with no chart library, and
`web/src/features/summary/palette.ts` cycles five CSS-variable colors. Period presets (today /
ISO-week Monday start / month / custom) are computed in `web/src/lib/dates.ts` from the profile
timezone via `Intl` (`en-CA` formatting parts); "Bulan ini" sends **no** `from/to` params so the
server window (D26) is authoritative.
*Rationale:* spec §9 mentions Recharts but the UI needs only two primitives; hand-rolled SVG added
~0.5 kB gzip versus a full dependency, and the text lists next to each chart provide the required
accessible alternative.
*Trade-off:* no interactivity (hover tooltips, drag) — revisit only if a later milestone needs it.
*Status:* **Implemented and tested in M3 (2026-10-24).**

### D26 — Summary semantics are server-computed, including budget scaling (M3)
All aggregation lives in `summary/SummaryService.java` (`JdbcClient` SQL): KPI totals net of income
with `savingsRate = null` when income <= 0; largest-remainder shares summing to 100; trend rows
zero-filled; the table splits subtotals (always exact, GROUP BY) from capped detail rows
(`limit` 1..5000, default 2000, `truncated` flag). DAILY budgets are compared against the range by
scaling `amount x days-in-range`; MONTHLY budgets directly.
*Rationale:* D5 (the server owns arithmetic) plus spec §5.6's "agregasi di SQL"; scaling daily
budgets keeps one consistent budget-vs-actual answer per range.
*Trade-off:* a month-wide comparison of daily budgets distorts per-day intent — the Hari Ini page
(D24) remains the authoritative daily-limit view.
*Status:* **Implemented and tested in M3 (2026-10-24).**

### D27 — Reference-image UI patterns were adopted; the teal identity stands (2026-10-24) — **Superseded by D32 (2026-10-24)**
`docs/referensi-ui.webp` + `SKILL-UI-UX.md` (non-normative) were compared against the implemented
UI and the user chose "adopt the patterns, keep teal": pattern-level borrowings only —
TickProgress barcode bars (`web/src/components/ui/tick-progress.tsx`, CSS `.tick` +
`--tick-*` tokens in `web/src/styles/index.css`, clip-path not scaleX, reduced-motion safe), a
hero gradient header via `PageShell tone="hero"` (`web/src/components/layout/page.tsx`),
device-time greeting (`lib/dates.ts greetingPart`), and reference-style KPI
cards with tinted icon circles in the summary page (lucide icons — already a dependency).
*Trade-off:* at ~14px height the ticks read as texture rather than a barcode; the blue palette,
AI-Insights/Goals screens, and per-route theme-color remain out of scope (the functional spec v5
has no such features; teal + Indonesian strings stay the source of truth).
*Status:* **Implemented 2026-10-24; the palette half of this decision was reversed the same day by
D32** (the patterns — TickProgress, hero gradient, greeting, icon circles — survive inside the new
blue token system).

### D28 — M4 closing semantics: archive log is disposable for reopen, permanent for delete-data (2026-10-24)
Reopen (`POST /closings/:id/reopen`) clears `transactions.closing_id` and **deletes the `closings`
log row**, per the user's choice ("hapus log") — no migration needed; the Excel file of a reopened
period can no longer be re-downloaded. `DELETE /closings/:id/data?confirm=HAPUS` deletes the
archived transactions permanently but keeps the log, so export keeps working (totals from the log,
empty table body). Close with zero matching transactions → `422` "Tidak ada transaksi untuk rentang
ini"; reversed range → `400 INVALID_RANGE`. Export is one POI SXSSF workbook built into a `byte[]`
(the per-user volume is small) served with `Content-Disposition: filename=closing_YYYYMMDD-YYYYMMDD.xlsx`;
the spec's "streaming" is satisfied practically — rows are flushed by SXSSF and the response is a
single buffered sheet. Excel layout: header totals, 7-column table (`Tanggal/Jenis/Kategori/
Keterangan/Jumlah/Budget/Selisih`), per-category subtotal rows carrying `Budget` (DAILY ×
days-in-range, MONTHLY direct — same rules as D26) and `Selisih`, plus a Grand Total row summing
those columns; `= + - @`-prefixed text is quoted to block formula injection.
*Status:* **Implemented on 2026-10-24** (`api/.../closing/`, `ClosingFlowTest` 14 tests).

### D29 — M5 backup.json is a client-typed download; import is merge-idempotent only (2026-10-24)
`GET /export/backup.json` returns the full briefcase as JSON (`application/json`, `Content-Disposition
attachment backup_YYYYMMDD.json`, v1). The web download calls the Orval client `exportBackupJson()`
(the mutator already parses JSON) and re-serializes `JSON.stringify(data, null, 2)` into a Blob — no
manual fetch needed, unlike the XLSX path. `POST /import` accepts the same shape (10 MiB body cap →
`413`, malformed JSON → `400 MALFORMED_REQUEST`), and merges idempotently: same `(type, name_key)`
categories are reused and transactions/budgets re-pointed at them, closing IDs are remapped, none of
the user's existing rows are deleted. Per the user's decision there is **no replace mode** — a wrong
book import can only be undone by deleting data or restoring a DB backup. Re-run of the same file =
zero new rows (counters return `0` for already-present data).
*Status:* **Implemented and tested in M5-A** (`export/ExportService`, `export/ImportService`,
`ExportImportFlowTest` 7 tests).

### D30 — Login rate limiting is in-memory Bucket4j keyed per-IP + per-email with progressive delay (2026-10-24)
`auth/LoginRateLimiter` consumes one token per login attempt: per remote IP 20/min
(`Bandwidth.refillIntervally`), per normalized email 5 per fixed 15-minute window, and a progressive
"not-before" delay after failures (500 ms × 2^n capped at 8 s, reset on success — decided with the
user). Attempt order in `AuthService.login`: IP token → email window token → delay check → auth;
failures record before the 401, success resets the delay. Over-limit returns `429 RATE_LIMITED` with
an integer `Retry-After` (seconds, ceil of the next refill; IP lockout reports 60). The limiter is a
plain `@Component @ConfigurationProperties("app.rate-limit")` map holder — **single-instance
memory only**; horizontal scaling would need Redis (out of scope, spec targets single-instance VPS).
It is disabled in the test profile and driven by env (`RATE_LIMIT_*`) elsewhere.
*Status:* **Implemented and tested in M5-B** (4 new tests; deep-speed `AuthRateLimitTest` window +
`AuthRateLimitDelayTest` 2 s delay context).

### D31 — Web offline outbox: ordered IndexedDB queue, stop-on-retryable, drop-on-4xx (2026-10-24)
`web/src/lib/outbox.ts` stores entries `{id, createdAt, kind, …}` under `pet:outbox` (idb-keyval):
`tx-create` (client UUIDv7 body + optional `categoryName` for an offline inline category),
`tx-edit`, `tx-delete`, `category-create`. `flushOutbox` processes strictly in `createdAt` order:
NetworkError/`>=500`/`429` → stop and retry later; any other `ApiError` (e.g. 404/422) → dropped
with a failure toast so bad data cannot wedge the queue; a `404` on `tx-delete` counts as done.
`category-create` results feed an in-memory `(type,name)→id` map that back-fills the following
`tx-create` with `categoryName`. While queued, rows are shown optimistically in every list2 query
(react-query `setQueriesData` with `pendingSync` → the "Belum tersinkron" badge). Flush triggers:
`online` event, focus/visibility, 60 s interval. Budgets, categories, closing, `/me` changes stay
online-only per spec (their NetworkErrors surface as the plain offline toast).
*Status:* **Implemented and tested in M5-C** (`outbox.test.ts` 10 tests; forms/today/transactions/
settings wired).

### D32 — Visual system normative source is `docs/ui-ux-finance-mobile-first.md` (2026-10-24)
The teal design (`--primary: oklch(0.51 0.1 185)`) is **replaced** by the blue mobile-first token
set (§3: `--primary-500:#0DB1E8`, kategori pink/red/purple/orange/mint, `--chart-line:#D6407F`,
radius 30/24/22, Plus Jakarta Sans, 14 token tipografi §3.1). `web/src/styles/index.css` carries
both the raw tokens and the §3.4 shadcn mapping, so Radix/shadcn behavior & a11y are kept while
all styling follows the tokens; components must not use raw hex. Functional spec v5 remains the
source of truth for data/features/routes/behavior.
*Rationale:* user directive — the doc is normative for everything visual and was measured from
the reference images (390px basis, ±4px tolerance).
*Trade-off:* white-on-`--primary-500` contrast ≈2.5:1 is kept deliberately for visual fidelity
(§12 allows it; text on buttons ≥16px/500); `--primary-600:#0779A8` stays available if an a11y
audit is demanded.

### D33 — Insights content is computed locally from real API data (2026-10-24)
`features/insights/rules.ts` derives the headline (largest ±5% swing in `expenseByCategory`
current vs previous equal-length period via `lib/periods.ts`), the detail line (summed budget
overspend), and ≤4 suggestion rows (over-budget, near-limit, rise swing, missing daily limit,
top-category fallback). No external AI service; rendering never depends on one (§10).
*Rationale:* spec v5 has no AI endpoint; the doc allows "aturan lokal atau layanan AI".
*Trade-off:* heuristics are simple; a future service can replace `rules.ts` alone.

### D34 — Goals is a client-side [EKSTENSI] feature on localStorage (2026-10-24)
`/goals` (§6.3) has no spec-v5/API backing, so goals persist in
`localStorage['pet.goals.v1']` (`lib/goals-store.ts`, UUIDv7 ids, `goalPercent = saved/target`
clamped — never hardcoded, §10). The hero illustration is an **original** SVG asset
(`src/assets/goals-hero.svg`), not the reference character (§1.6, rule 6).
*Rationale:* the doc mandates the Goals screen visually but the backend spec must not be
extended without a user decision; localStorage keeps it reversible.
*Trade-off:* goals are per-device and not in `backup.json`; promoting to an API feature would
need a migration + endpoints.

### D35 — Receipt scan: server-side Tesseract CLI + pure heuristic parser, images never stored (2026-10-25)
`POST /api/v1/receipts/scan` (spec v5 has no receipt feature — added on user request). The API
runs the `tesseract` **CLI** via `ProcessBuilder` (`-l ind+eng --psm 6`, 25 s timeout) instead of
a JNI/cloud dependency: the runtime image gains only `tesseract-ocr-{ind,eng}`, tests mock the
`TextExtractor` interface, and no native Java dependency is added. `ReceiptParser` is a pure
function (amount from TOTAL/Jumlah lines with a one-line carry, exclusion keywords, grouped-number
fallback; dd/mm/yyyy | yyyy-mm-dd | "24 Okt 2026" dates; first alphabetic line as merchant;
confidence 0–100). The client auto-saves only at confidence ≥60 (`features/receipts/scan-page.tsx`),
otherwise shows a prefilled confirm form; the transaction is saved through the existing idempotent
`PUT /transactions/{id}` (client UUIDv7, EXPENSE, no category) — no new write path. Upload images
go to a temp file and are deleted in `finally`; nothing is persisted (privacy + storage).
*Rationale:* offline-capable, zero marginal cost, honest fallback UX; matches spec principle
"calculation on the server" (OCR+parse server-side, client only formats/displays).
*Trade-off:* heuristics beat a real ML receipt API on messy photos; confidence gating keeps bad
reads from auto-saving. A future paid OCR service can replace `TextExtractor` only.

**Follow-up 2026-10-26 (misread total):** user's real receipt scanned 69.900 instead of 69.300 —
Tesseract confused `3→9` in the bold "Grand Total" line and `strictAmount = max(...)` blindly
trusted it (and "Subtotal" also counted as a total candidate). `ReceiptParser` now performs an
arithmetic cross-check: subtotal (excluded from the max) + fee lines vs the selected total vs
non-cash payment lines, with a one-digit-confusion rule (`digitSimilar`). Corrects only when
corroborated (payment agrees with the sum, or exactly one digit differs); never touches larger
mismatches; skips the sum rule on discount lines. Unit-tested with the exact failing text; the
limitation of self-consistent multi-line misreads (e.g. synthetic drill 63.008+6.300=69.308) is
documented. See `api-reference.md` "Receipt parsing".

**Follow-up 2026-10-27 (akurasi end-to-end, user masih salah total di foto asli):** diagnosis
berbasis teks OCR NYATA (fitur baru `app.receipt.debug-return-ocr-text` + probe terhadap
`coffee-calf.jpeg`): Tesseract 4.1.1 di jammy membaca bold-thermal "69.300" sebagai 69,900 (psm 6)
/ "69.00" (psm 4) / 69400 (5.3 raw), label rusak jadi `PBI`/`Aris`/`Oris`. Tiga perbaikan:
(1) **pra-pemrosesan gambar Java-murni** `ReceiptImagePreprocessor` (scale → grayscale →
contrast-stretch persentil → mask latar gelap jendela 51px → crop kertas; Sauvola binarization
DIEVALUASI lalu DIBUANG — terukur merusak digit tebal "== 9.900"; fallback ke asli bila OCR
preprocessed gagal); (2) runtime image **jammy → noble (Tesseract 5.3.4)**; (3) parser toleran
label-noise (`pbl?i`, `[aou]ris` — lookbehind `(?<![a-z])` tetap melindungi kata "baris").
Hasil drill HTTP live dengan foto asli user: `{"amount":69300,"confidence":100,"description":
"Kopi Calf Jatiwarna"}`. Kedua teks 5.3 (raw & preprocessed) dan ketiga teks 4.1.1 (psm 4/6, proc)
terkunci sebagai tes unit.

**Koreksi desain 2026-10-27 (kasus BEEPOS `sample/test.jpg`: terdeteksi 51.000, Total sebenarnya
191.475):** mask-latar-gelap + crop pada preprocessor terbukti MENGHANCURKAN angka di bawah bayangan
gelap di atas kertas (baris Total foto BEEPOS jadi "-¢" — padahal raw OCR sudah benar dan parser
sudah memulihkan 191475). Keputusan: preprocessor disederhanakan jadi scale+grayscale+stretch SAJA
(mask/crop/sauvola dihapus permanen), dan `ReceiptScanService` memakai strategi **best-of**: OCR
gambar asli (baseline, semantik error tetap) DAN gambar preprocessed, parser memilih hasil
ber-confidence lebih tinggi — pra-pemrosesan tidak pernah bisa merugikan. Live drill: BEEPOS →
191475 conf 85 (tanggal "2093" hasil misread ditolak validasi future-date — benar), CALF tetap
69300 conf 100. Teks OCR asli BEEPOS terkunci sebagai tes unit (API 167/167).

### D36 — Env config: no inline defaults + `spring-dotenv` reads `api/.env` (2026-10-26)
`application.yml` placeholders are now **required** (`${DB_HOST}` without `:default`) — fail-fast
when a value is missing. Local dev gets values from **`api/.env`** (gitignored) via the runtime
dependency `me.paulschwarz:spring-dotenv:4.0.0` (registers an `EnvironmentPostProcessor` that adds
`.env` as a Spring PropertySource; missing file is tolerated). Containers keep getting values from
`infra/docker-compose.yml`, which now passes **all** `app.*`/datasource/cookie variables with
compose-level fallbacks. The `test` and `openapi` profiles carry explicit values so CI needs no
`.env` at all.
*Rationale:* the user first added `me.xdrop:dotenv-maven-plugin:1.0.4` — that artifact does not
exist on Maven Central (group `me.xdrop` only publishes `uzzywuzzy`/`jand`) and it broke
`mvn install` at plugin resolution. A Maven plugin also cannot inject real env vars into the
forked `spring-boot:run`/app JVM; an in-app PropertySource can, and it works identically for
`java -jar`, `spring-boot:run` and tests.
*Trade-off:* `.env` is dev-only convenience — production still refuses to start on a missing
variable (compose `${DB_PASSWORD:?…}`), which is the desired fail-fast behavior.

### D37 — Password recovery: CLI-issued one-time code + in-app `/reset-password` page (2026-10-26)
User request: a "Lupa password?" flow in the UI. Spec v5 §5 decision was "reset via CLI (no email
server for 1 user)" and the stack genuinely has no SMTP, so a classic "email me a reset link" is
impossible. Chosen shape keeps the spec principle (issuance stays server-side) but adds a secure
self-service **consume** path: CLI `issue-reset-code` prints a 20-char hex code (SecureRandom,
SHA-256 in new `password_resets` table via `V3`, TTL 30 min, single-use, replaced on re-issue);
the public, CSRF-guarded `POST /auth/reset-password` accepts {email, code, newPassword}, answers
unknown-email/wrong/expired/reused identically (400 `INVALID_RESET_CODE`, anti-enumeration), then
Argon2id-rotates the password, marks the code used, and **deletes every Spring session of that
principal**. Attempts reuse `LoginRateLimiter` via a new action-keyed API (`email#action` buckets,
"login"/"reset" messages) so the two flows can't lock each other out. Web: `/reset-password` page
built from the existing login-page primitives (max-w-sm, Label/Input/Button, zod, aria-live error
banner, toast) plus a hint block with the CLI command; `/masuk` gained the link.
*Rationale:* only someone with server access can start a reset (matches single-owner threat model,
like the existing `reset-password` CLI), while the owner gets a phone-friendly flow; no email infra,
no open password-change endpoint (CSRF + unguessable code + rate limit).
*Trade-off:* requires a shell step to *begin* recovery (inherent without email/SMS); the old CLI
`reset-password` remains for headless use. Validation order favors UX: bean-validation rejects short
new passwords before consuming the code.

### D38 — Observability batch: JSON logs, X-Request-Id correlation, service stop-watch (2026-10-26)
Per `next-action.md`. Deliberately minimal additions in new package
`api/src/main/java/com/fastwork/expense/observability/`:

- **`logback-spring.xml`** — `springProfile` split: `prod` = `LoggingEventCompositeJsonEncoder`
  (UTC `timestamp`, `level`, `logger_name`, `thread_name`, `message`, `mdc`, `logstashMarkers`,
  `stackTrace`→`exception`, custom `monolith_module`, static `app` field) to stdout; `!prod` = text
  pattern with `rid=`/`uid=`. No file appenders — Docker log driver owns retention. Boot's
  `logging.level.*` still governs levels.
- **`monolith_module`** derived from the **logger name** first segment under `com.fastwork.expense`
  (`MonolithModules`: transaction/auth/…; root class → `app`; everything else → `platform`).
  Chosen over MDC-set-per-call because it needs zero code at call sites and can never be poisoned
  by user input. Emitted via a ~10-line `MonolithModuleJsonProvider`.
- **No `traceId`/`spanId` fields** — no Micrometer Tracing in the stack; fabricating ids would lie.
  `requestId` (below) is the correlation unit; decision recorded here because the prompt listed them.
- **`RequestCorrelationFilter`** (registered via `FilterRegistrationBean`,
  order `HIGHEST_PRECEDENCE+10`) — accepts inbound `X-Request-Id` only if it matches
  `[A-Za-z0-9_-]{1,64}`, else generates 32-hex UUID; always echoes the effective id in the response;
  removes only **its own** MDC key in `finally`.
- **`UserContextMdcFilter`** added **after `SecurityContextHolderFilter`** in the security chain —
  `userId` MDC comes only from the authenticated `PetPrincipal` id, never from headers; same-key
  cleanup in `finally`. Virtual threads + synchronous MVC mean per-request ThreadLocal MDC is safe;
  any future `@Async`/executor must copy MDC explicitly.
- **`LoggingAspect`** (`spring-boot-starter-aop` added) around `execution(public * com.fastwork
  .expense..*Service.*(..))` — the app's own naming convention *is* the module boundary; no
  per-class wiring needed. `System.nanoTime()`, threshold
  `app.observability.slow-threshold` (default **500 ms**, `ObservabilityProperties`, kill switch
  `enabled`); success-fast → DEBUG, success-slow → **WARN**, exception path rethrows **without
  logging** (stacktrace is owned by `GlobalExceptionHandler` → no duplicate logs). Logstash markers
  carry `operation`/`durationMs`/`outcome`; no args or return values are ever logged. Documented
  caveat: service duration ≠ SQL duration.
- **Native queries**: the prompt's `Repository`-layer architecture conflicts with the established
  convention (JdbcClient native SQL inside services across `transaction/today/summary/closing/
  export` — decisions D-series). Least-disruptive safe solution chosen: **keep the convention**;
  audited instead (§10–§12): every value is a named parameter, `ORDER BY`/keyset come from the
  `TransactionSort` enum whitelist, `LIKE` is escaped with `ESCAPE '\'`, LIMIT clamped
  `1..200` (`MAX_LIMIT`), count/totals share the same filter predicate. Lock the audit in with
  `TransactionQuerySafetyTest` (injection strings in sort/q/cursor).
- **Transactions**: read paths already `@Transactional(readOnly = true)` repo-wide — verified,
  unchanged (no speculative edits).
- **HikariCP**: **left untouched** — no workload measurements exist; current env-tunable
  pool (`DB_POOL_MAX/MIN`, connection-timeout 10 s, single instance vs postgres `max_connections`
  100, plus pg_dump/session overhead) is a sane starting point, explicitly labeled *not*
  production-tuned. `keepaliveTime` etc. deferred until metrics justify them.
- **Dependencies**: only `spring-boot-starter-aop` + `net.logstash.logback:logstash-logback-encoder`
  **8.1** (latest stable, compatible with Boot 3.5's Logback 1.5.x, managed transitively — no
  duplicate logging backend).

*Validation:* API **158/158** (`mvnw clean install`, +24 tests), `spotless:check` clean; live prod
drill: `X-Request-Id: slow-drill-1` echoed; JSON WARN line contained
`userId`/`requestId`/`monolith_module":"receipt"`. See `task-history.md`.

### D39 — Liquid tab bar tanpa Framer Motion: spring rAF mandiri (2026-10-26)
`tab-navigation-revisi.md` meminta liquid/melting bottom bar ala referensi MENISCUS dengan arsitektur
"Framer Motion + SVG". Bar baru `components/layout/liquid-tab-bar.tsx` menggantikan `BottomNav`
(5 route nyata app, bukan 4 tab demo). Framer Motion sempat dipasang — **+48 kB gzip menembus budget
150 kB** spesifikasi §8 (dipaksa `build:check`, gerbang CI) → dependency dihapus penuh
(`package.json` + lockfile bersih). Pengganti: kelas `Spring` ~60 baris (titik awal spesifikasi
300/30/1, lalu dilunakkan ke **170/21/1** atas permintaan user akan sensasi pindah yang lebih halus;
ζ≈0.81 → overshoot ~1%) dengan semi-implicit Euler + substep, satu loop rAF yang
SETIAP FRAME menulis `path.d`, `transform` bead, dan `transform` label dari SATU nilai posisi —
bead & socket secara konstruktif tidak bisa drift. Warna (revisi user di hari yang sama) mengikuti
biru bawaan aplikasi: surface `#092534`, bead `--primary-500 #0db1e8` + glow, label `#3cc4f0` —
bukan multi-aksen per tab seperti referensi demo. Drag pointer → jump
per-event, lepas → nearest tab + spring/navigate; `prefers-reduced-motion` → jump tanpa animasi.
Socket = kubik Bézier dengan kontrol point sejajar tepi bar dan dasar mangkuk → tangen-horizontal
(G1) di kedua sambungan; `EDGE_PAD` menjamin kawah tidak pernah memotong sudut membulat di tab
pertama/terakhir.
*Rationale:* task mengizinkan adaptasi ke project ("adapt to the existing project rather than
forcing a migration"); budget bundle adalah constraint produk yang lebih tinggi dari preferensi
library. Implementasi manual justru menghilangkan lapisan state library untuk kasus 1 DOF ini.
*Trade-off:* tidak ada ecosystem motion (stagger, layout animation) — tidak dibutuhkan di sini;
spring harus di-maintain sendiri (ter-cover 4 tes visual Playwright dengan stub API).

### D41 — Hardening keamanan API: IP bukan kunci, sesi dipertegas, passkey ketat (2026-11-12)
Batch 8-task dari audit keamanan 2026-11-12 (spec:
`docs/superpowers/specs/2026-11-12-api-security-hardening-design.md`):

- **IP bukan kunci keamanan** — rate limit berbasis per-email + **bucket global** per menit
  (`RATE_LIMIT_GLOBAL_PER_MINUTE`, default 60); header `X-Forwarded-For`/`X-Real-IP` tidak
  dipercaya (`server.forward-headers-strategy: none`; edge Pages menimpa `X-Forwarded-For` dari
  `CF-Connecting-IP`). Alasan: deploy di belakang proxy membuat IP semua orang sama.
- **Sesi dipertegas** — id sesi dirotasi saat login (`changeSessionId`, anti-fixation) dan saat
  ganti password (invalidasi sesi perangkat lain dulu, baru rotasi); id sesi tidak pernah
  di-log mentah (hanya SHA-256 fingerprint); **idle timeout 24 jam** (dari 30 hari).
- **Passkey ketat** — user verification `REQUIRED` (biometrik/PIN wajib) di registrasi & login,
  origin harus **persis** (subdomain ditolak), challenge **sekali pakai + TTL 5 menit** (hangus
  sebelum verifikasi, replay → `PASSKEY_INCOMPLETE`), `POST /passkey/login/options` ikut limiter.
- **Forgot-password seragam** — OTP tidak membocorkan keberadaan akun: semua alamat dijawab
  sama (D40), kegagalan provider ditangkap → tetap 204, fitur email mati → 503 + WARN berthrottle.
*Trade-off:* bucket global bisa dipakai pihak asing menahan login owner ≤60 detik (diterima;
dapat dinaikkan via env); challenge 5 menit memaksa user memulai login ulang bila lambat.

## Deferred

### D19 — 2FA / passkeys
Deferred (spec decision O4). Recommended later because the data is financial; Spring Security
supports WebAuthn/TOTP would need a separate credential table.

### D20 — Real domain
Still undecided; `sslip.io` placeholder used so Let's Encrypt works.

### D21 — Shared ledger for multiple users
Explicitly out of scope now (spec §12 O7); would need a new migration.

### D22 — Error tracking (Sentry/GlitchTip) and JSON structured logging
Sentry/GlitchTip still optional in spec §8 — **not** implemented. The JSON structured-logging half
of this decision was implemented 2026-10-26 (D38): prod profile logs one JSON object per event via
logstash-logback-encoder; dev/CLI keep human-readable text.

### D40 – Reset password via OTP email (Brevo) (2026-11-06)
Supersede the CLI-only recovery part of D37 (CLI `issue-reset-code` tetap sebagai jalur darurat):
`POST /auth/forgot-password` mengirim **OTP 8 digit numerik** (`SecureRandom.nextInt(90_000_000) +
10_000_000`) ke email terdaftar via **Brevo HTTP API**; jawaban selalu 204 generik (anti
enumerasi). Kode tetap SHA-256 hash + TTL 30 menit + single-use; sukses reset tetap membunuh semua
sesi aktif (`PasswordResetService`). Provider dipilih karena domain belum ada (D20) dan kuota
gratis 300 email/hari cukup untuk 1 user; **nol dependency baru** (RestClient dari starter-web).
Fitur mati secara default (`app.email.enabled=false`): step 1 membalas 503 `SERVICE_UNAVAILABLE`
via `NoopEmailSender` dan baris reset ter-rollback – deploy tetap aman sebelum fitur diaktifkan
via env `EMAIL_ENABLED`/`EMAIL_API_KEY`/`EMAIL_FROM`. Web `/reset-password` kini 2 langkah (dari
D37 form satu langkah); instruksi CLI (`resetHowTo`/`resetCliCommand`) dihapus dari UI.
*Trade-off:* butuh kredensial pihak ketiga saat prod (set env di SnapDeploy), dan kegagalan kirim
email membuat pemulihan self-service tak terpaksa di saat itu – fallback CLI menutupi.
