# Testing — personal-expense

## Commands

| Scope | Command | Notes |
|---|---|---|
| Root (web only) | `pnpm test` / `pnpm lint` / `pnpm typecheck` / `pnpm build` | Root scripts delegate to `@pet/web` (verified 2026-10-23) |
| Web unit | `pnpm --filter @pet/web test` | Vitest, `jsdom`, setup `web/src/test/setup.ts` |
| Web typecheck | `pnpm --filter @pet/web typecheck` | `tsc -b --noEmit` over the three project references |
| Web lint | `pnpm --filter @pet/web lint` | ESLint flat config (type-checked rules) |
| Web format check | `pnpm --filter @pet/web format:check` | Prettier; `src/api/generated` is ignored |
| Web build + budget | `pnpm --filter @pet/web build:check` | `tsc -b && vite build && node scripts/check-bundle-size.mjs` |
| Web e2e | `pnpm --filter @pet/web e2e` | Playwright; needs a running API + a created user |
| API tests | `mvn -B verify` inside `api/` (or `./mvnw verify`) | Surefire; Testcontainers needs Docker |
| API format | `mvn spotless:apply` | google-java-format AOSP |
| OpenAPI export | `mvn verify` inside `api/` (profile `openapi`) | Writes `docs/openapi.json` |
| Client regeneration | `pnpm --filter @pet/web api:generate` | Orval, reads `docs/openapi.json` |
| API coverage | included in `mvn verify` | JaCoCo 0.8.13: `prepare-agent` + `report` + `check` (gate 0.996 line / 0.979 branch, `api/target/site/jacoco/`) |

## Test inventory

### Web unit tests (Vitest) — 9 files, 67 tests (run 2026-10-31)
- `web/src/api/mutator.test.ts` — `request`: JSON utuh, `ApiError` dari body error, 204 / 200
  tanpa Content-Type → `undefined`, 200 ber-HTML → `UnexpectedResponseError` (bukan sukses —
  insiden cache persist 2026-10-30), kelas error tak saling tumpang tindih, `AbortError`
  diteruskan apa adanya.
- `web/src/lib/format.test.ts` — `formatRupiah`, `formatNumber`, date formatting (and that a
  `YYYY-MM-DD` string is not shifted across time zones).
- `web/src/lib/parse-amount.test.ts` — `parseAmount` (`25k`, `1,5jt`, `2JT`, `1.5m`, `25 000`,
  rounding, invalid input) and `isValidAmount` bounds.
- `web/src/lib/dates.test.ts` — zoned ISO date, ISO-week Monday start, addDays, greeting parts.
- `web/src/lib/outbox.test.ts` — queue ordering, stop-on-retryable, drop-on-4xx, back-fill.
- `web/src/lib/series.test.ts` — `mockSeries` deterministik 120 titik 0..1, `normalizeSeries`
  min–max/flat/kosong, `downsample` (120 max + titik terakhir).
- `web/src/lib/goals-store.test.ts` — CRUD localStorage `pet.goals.v1` + `goalPercent`
  (28%/32% mock, clamp 0–100, target 0).
- `web/src/lib/webauthn.test.ts` — 14 tes (2026-10-31): roundtrip base64url tanpa padding,
  `parseCreationOptions`/`parseRequestOptions` (bungkus `publicKey`, input object maupun string
  JSON, bidang biner ter-decode, payload rusak → `UnexpectedResponseError`), serialisasi
  `toRegistrationJson`/`toAssertionJson` (format webauthn-json, `userHandle` null), deteksi
  peramban di jsdom, pemetaan `isPasskeyCancelled`/`passkeyErrorText`.
- `web/src/features/insights/rules.test.ts` — `deriveInsight` (rise/fall/none, ambang 5%),
  `insightHeadline`/`insightDetail`, `deriveSuggestions` (maks 4, over-budget, tanpa limit,
  fallback).

Coverage config lives in `web/vite.config.ts` (`provider: 'v8'`, excludes `src/api/generated`).

### Web e2e (Playwright) — `web/e2e/auth.spec.ts`, 3 specs
1. Login from a phone viewport lands on "Hari Ini" and shows the navigation.
2. Wrong password shows the message "Email atau password salah".
3. The settings page shows the signed-in profile.

Config: `web/playwright.config.ts` — `testDir: ./e2e`, device `Pixel 7`, `baseURL` from
`PET_BASE_URL` (default `http://localhost`), credentials from `PET_EMAIL` / `PET_PASSWORD`,
`workers: 1`, `retries: 1` in CI.

### Web visual QA (Playwright) — `web/tests/visual/`, 6 specs / 25 tests (run 2026-11-11: 25/25)
Config terpisah `web/playwright.visual.config.ts`: viewport **390×844**, `deviceScaleFactor: 2`,
`reducedMotion: reduce`, `webServer` menjalankan `pnpm dev` (reuse jika sudah jalan). Tidak butuh
API/stack — semua respons di-stub via `page.route` (`/api/v1/me`, `/summary**`, `/receipts/scan`,
`/transactions/*`, localStorage goals mock §10.1).
- `qa.spec.ts` (4 specs): Dashboard `/ringkasan`, Insights `/insights`, Goals `/goals` —
  screenshot ke `tests/visual/out/` (gitignored) + ukur `getBoundingClientRect` lewat
  `data-qa` vs tabel §3.2 (toleransi ±4px: balance 240, metric 131, row 72, tick 30/32,
  insight 310, suggestion 84, goal 134, add-goal 60, pill/badge 30, icon 50, hero 276,
  overlap container −28, goal% 28/32) + spec overflow horizontal 320–1440px × 3 rute.
- `scan.spec.ts` (4 specs, 2026-10-25): alur Scan Struk — confidence ≥60 → tersimpan otomatis,
  <60 → form konfirmasi terisi → simpan, 422 `RECEIPT_UNREADABLE` → error + "Coba lagi"/"Isi
  manual", tanpa foto → dropzone (`[data-qa="scan-*"]`).
- `smoke.spec.ts` (4 specs): screenshot 390px hari Ini/Transaksi/Kategori/Pengaturan/404 +
  login (sesi 401); **konten desktop seragam** (7 rute @1280 — `[data-qa="page-container"]`
  lebar 1120±4 terpusat); **wheel picker rentang tanggal** (3 listbox, preset → apply →
  trigger tanpa elipsis, sort sheet); Hari Ini responsif (overflow 320–1440 + screenshot
  desktop 1280).
- `login.spec.ts` (5 specs, baru 2026-11-11): halaman `/masuk` versi revisi — mode gelap
  (heading "Personal Expense Tracker" + `[data-qa="login-brand"/"login-title"/"login-illustration"]`
  + 2 `[data-qa="login-field"]`), mode terang, desktop 1280 dua kolom, `/reset-password` memakai
  shell yang sama, dan overflow 320–1440. Semua respons `/api/v1/me` di-stub 401.

Run: `pnpm exec playwright test --config playwright.visual.config.ts` (butuh `pnpm e2e:install`
sekali bila browser belum terpasang).

**Environment (mesin ini, 2026-11-11): `pnpm` TIDAK bisa dipakai** — shim nvm mengembalikan
"CommandNotFound" dan `corepack pnpm` menggantung (butuh unduhan). Setara yang dipakai:
`npm --prefix web run <typecheck|lint|test|build:check>` dan `web\node_modules\.bin\playwright.cmd
test --config playwright.visual.config.ts`. Karena `webServer` di config visual memanggil
`pnpm dev`, dev server harus dijalankan manual lebih dulu (rely `reuseExistingServer: true`):
`node web\node_modules\vite\bin\vite.js` dari folder `web` (log ke file temp).


### API tests (JUnit 5 + Spring Boot Test + Testcontainers)
- `api/src/test/java/com/fastwork/expense/PostgresIntegrationTest.java` — abstract base with a
  `postgres:17-alpine` container started **once per JVM process** in a static block (no
  `@Container` lifecycle, `.withReuse(true)` removed — see `known-issues.md` issue 3);
  `@Testcontainers(disabledWithoutDocker = true)` keeps the skip semantics; datasource properties
  injected via `@DynamicPropertySource`.
- `api/src/test/java/com/fastwork/expense/auth/AuthFlowTest.java` — 13 tests: public health,
  unauthenticated `/me`, wrong password, blank-field validation, login sets the session,
  CSRF required for mutations, profile update, invalid timezone, password change (wrong + correct +
  too short), logout invalidation, CSRF cookie issuance, duplicate email.
- `api/src/test/java/com/fastwork/expense/category/CategoryFlowTest.java` — 10 tests: auth 401,
  create expense/income, duplicate name 409 (case-insensitive), invalid names 400, list filters
  (`type`, archived behavior), rename + rename conflict 409, rename unknown id 404, delete
  unused 204, delete unknown 404.
- `api/src/test/java/com/fastwork/expense/transaction/TransactionFlowTest.java` — 14 tests:
  idempotent PUT (same id → data replaced, no duplicates), the income without source 422, the
  category archived / type mismatch 422, the unknown category 404, the amount bounds 400,
  restricting a foreign id to PUT/PATCH/DELETE → 404 without side effects, filters (type, date
  range, q search), totals from the filter, keyset pagination (limit 2 over 4 rows), all six sort
  orders, PATCH per-field update, delete → undo via re-PUT restore.
- `api/src/test/java/com/fastwork/expense/budget/BudgetFlowTest.java` — 9 tests: unauthenticated
  401, idempotent PUT (update, no duplicate row), income category 422, unknown category 404,
  validation 400 (amount < 0, amount > max, invalid period, 201-char description), list join keeps
  category names ordered A-Z and exposes `categoryArchived`, delete 204 then repeated 404, budgets
  of archived categories stay listed, and the foreign budget is invisible/untouchable (singular
  listing per user).
- `api/src/test/java/com/fastwork/expense/today/TodayFlowTest.java` — 9 tests: unauthenticated 401,
  no daily limit → `dailyLimit`/`remaining`/`status` absent, thresholds AMAN (< 80%)/WASPADA
  (80–100%)/MELEBIHI (> 100%) including a negative remaining, monthly budgets never listed, income
  does not consume the limit, closed transactions are excluded (the test inserts a `closings` row
  first, then sets `closing_id`), unclassified expense does not appear in the per-category block,
  the default date follows the user's timezone (`Pacific/Auckland` fixture), unparseable `date`
  → 400 `MALFORMED_REQUEST`.
- `api/src/test/java/com/fastwork/expense/today/TodayStatusTest.java` — 3 unit tests for
  `TodayStatus.of` including the spent ≤ 0 / limit ≤ 0 edge cases.
- `api/src/test/java/com/fastwork/expense/closing/ClosingFlowTest.java` — 14 tests (M4):
  unauthenticated 401; preview defaults to first/last open-transaction dates; an explicit preview
  range; no open transactions → preview today/today; reversed preview range → 400; close archives
  rows and removes them from the running list; close rejects reversed **and** empty (0 tx → 422)
  ranges; close requires both dates (400); list orders newest closure first; export parses via POI
  asserting meta + rows 6–8 + category subtotals (Budget/Selisih with D26 scaling) + grand row;
  export rejects a foreign/missing closing (404); reopen restores rows and deletes the log;
  reopening a foreign closing → 404; delete-data requires confirmation (`HAPUS`, wrong → 400
  `CONFIRM_MISMATCH`) and deletes permanently.
- `api/src/test/java/com/fastwork/expense/common/UuidV7Test.java` — 3 tests: RFC 9562 version/variant,
  timestamp in the high bits, uniqueness over 50 000 ids.
- `api/src/test/java/com/fastwork/expense/contract/OpenApiExportTest.java` — 1 test: boots a random
  port with profile `openapi`, fetches `/v3/api-docs`, writes `docs/openapi.json` without the
  `servers` block.
- `api/src/test/java/com/fastwork/expense/receipt/ReceiptParserTest.java` — 15 unit tests (2026-10-25):
  empty/null text, TOTAL/Jumlah keyword (incl. one-line carry "TOTAL\nRp 45.000"), change/discount
  exclusion, grouped-number fallback (confidence capped 55), plain digits ignored, amount clamp,
  English grouping, ISO/dd-mm/month-name/2-digit dates, swapped-day tolerance, future-date reject,
  merchant skips numeric/section lines, confidence sums to 100.
- `api/src/test/java/com/fastwork/expense/receipt/ReceiptScanFlowTest.java` — 8 integration tests
  (2026-10-25, `@MockitoBean TextExtractor`): auth 401 (with CSRF), missing part 400, empty file
  400 `INVALID_IMAGE`, non-image content-type 400, happy path 200 (amount/date/description/
  confidence), extractor throw → 422 `RECEIPT_UNREADABLE`, blank OCR text → 422, null-fields
  absent from JSON (`non_null`).

Suite total as of 2026-10-25: **125 tests** (`mvn -B -ntp verify` inside `api/`, BUILD SUCCESS).

### API coverage batch (2026-10-28) — suite now **402 tests**

JaCoCo added to `api/pom.xml` (`prepare-agent` + `report` + `check`, gate properties
`jacoco.line.minimum=0.996` / `jacoco.branch.minimum=0.979` — set to the ACTUAL achieved
ratios LINE 2686/2696 = 99.63%, BRANCH 1026/1047 = 97.99%, so new untested code fails the
build). Baseline before the batch: 80.1% line / 66.0% branch. `api/lombok.config`
(`lombok.addLombokGeneratedAnnotation = true`) filters Lombok accessors from the report.

New pure-unit classes (no Spring context): `cli/CliCommandRunnerTest` (20; production gained
testability seams `terminate`/`passwordFromEnvironment`/`readConsolePassword` — behavior kept),
`common/GlobalExceptionHandlerTest` (14, direct handler calls + standalone MockMvc),
`common/ConvertersTest` (7), `common/WebConfigTest` (4), `user/UserUnitTest` (9),
`auth/AuthUnitTest` (3), `auth/LoginRateLimiterUnitTest` (9),
`auth/PasswordResetServiceUnitTest` (4), `config/ConfigJdbcAndCsrfUnitTest` (6, includes
reflection into the private `SecurityConfig$CsrfCookieFilter`),
`receipt/ReceiptParserBranchTest` (52 branch matrix incl. reflection on `parseInt`/`confusable`),
`receipt/ReceiptImagePreprocessorTest` (14), `receipt/TesseractTextExtractorTest` (8 — fake
"tesseract" via OS `.bat`/`.sh` echo/exit scripts and a single-file `Hold.java` that closes
stdout then sleeps: deterministic timeout/interrupt on Windows AND Linux, no tesseract needed),
`receipt/ReceiptScanServiceUnitTest` (14, best-of two-pass with a real synthesized PNG),
`observability/ObservabilityUnitTest` (5), `export/ExportImportUnitTest` (9),
`export/ImportScenariosFlowTest` (26 validation/merge scenarios incl. cross-user ID clashes),
`closing/ClosingExcelWriterTest` (2, POI-reopen), `closing/ClosingEdgeFlowTest` (4),
`category/CategoryEdgeFlowTest` (5), `transaction/TransactionCursorFlowTest` (7 — keyset walk
for all 6 sorts + malformed cursors), `summary/SummaryEdgeFlowTest` (2), `today/TodayEdgeFlowTest`
(1), `budget/BudgetUnitTest` (2), `category/CategoryUnitTest` (1), `transaction/TransactionUnitTest`
(3), `auth/AuthEdgeFlowTest` (3), `config/HstsEnabledFlowTest` (1, second context with
`app.security.hsts-enabled=true`); shared web helper base `com.fastwork.expense.WebFlowTestBase`.

ImportService lost its `throwUnprocessable` ternary helper (rewritten to plain `if (x == null)
throw ...`): JaCoCo can never record a ternary arm whose method always throws (the probe sits
after the static invoke). `CliCommandRunner.terminate()` body (`System.exit`) and other listed
defensive lines are intentionally NOT covered — see pom comment + `task-history.md` "Backend
coverage pass" for the full justified residual (10 lines / 21 branches).

Behavior locked by `AuthEdgeFlowTest.disabledAccountCannotLogin`: a disabled account gets the
GENERIC "Email or wrong password" message, because `PetPrincipal.isAccountNonLocked()` shares the
enabled flag → Spring throws `LockedException` before `DisabledException` can surface; the
"Akun dinonaktifkan" branch of `AuthService` only lives under mocks (product decision pending —
see README queue).

### Passkey API batch (2026-10-31) — suite now **488 tests**

`mvn -B -ntp verify` → BUILD SUCCESS; JaCoCo **line 3163/3173 = 99,69%**, **branch 1134/1157 =
98,01%** (gate 0,996/0,979) — lolos dengan margin kecil; sisa cabang passkey = guard defensif.
Unit test placeholder `passkey/unit/*UnitTest.java` (rusak: impor tak ada, akses package-private
dari sub-paket, `assert true`) diganti unit test nyata — 58 @Test di paket passkey:
- `passkey/PasskeyFlowTest.java` — 19 integrasi (MockMvc + `FakeAuthenticator` buatan sendiri,
  CBOR/ES256 mini): register options → complete → list → delete, assertion login (discoverable),
  counter anti-replay (`frozenCounterAssertion`), CSRF.
- `passkey/PasskeyCredentialRepositoryTest.java` — 14 (parsing transports, algFromCose, dst).
- `passkey/PasskeyServiceTest.java` — 17 (opsi, maskEmail, guard `requireEnabled`).
- `passkey/WebAuthnServerTest.java` — 5; `passkey/PasskeyTest.java` — 3 (DTO/enum).
- `passkey/FakeAuthenticator.java` — bukan test: pembuat response WebAuthn-nya (pola
  Yubico TestAuthenticator) — format body di fixtures = format webauthn-json yang diharapkan
  server, dan menjadi acuan serialisasi frontend (`web/src/lib/webauthn.ts`).

### Issues-system batch (2026-11-06) — suite now **495 tests**

`mvn -B -ntp verify` → BUILD SUCCESS; 495/495 (488 + 7 baru `common/AuditLogTest` — maskEmail
4 cabang, clientIp termasuk edge header XFF putih-kosong via `isBlank`); JaCoCo gate 0,996/0,979
lolos. Perubahan produksi lain di batch ini (detail `task-history.md`): util `AuditLog` dipakai
AuthService/PasswordResetService/LoginRateLimiter; WARN log limiter; INFO backup/impor;
`TransactionService.totals()` tanpa join mati, `upsert()` `RETURNING` penuh;
`SummaryService.table()` grand-total sisi Java; migrasi `V5__query_tuning.sql` (partial index
closing + GIN trigram). Regresi config `d6497ab` (`WEBAUTHN_ENABLED` default `true`) dikembalikan
`false` — tanpa itu seluruh context gagal boot karena `api/.env` tak punya `WEBAUTHN_*`.
Rantai kontrak: verify regen `docs/openapi.json` → Orval `api:generate` → nol drift (endpoint
tidak berubah, jadi butir 2 issue "API baru tampil di Swagger" sudah terpenuhi sebelumnya).

## CI (`.github/workflows/ci.yml`)

| Job | Steps |
|---|---|
| `api` | `cd api && mvn -B -ntp verify`, then fails if `docs/openapi.json` changed (fixed on 2026-10-23; previously ran `mvn -B verify` at the root, where there is no `pom.xml`) |
| `web` | `pnpm install --frozen-lockfile` → `typecheck` → `lint` → `test` → `build:check` |
| `contract` | `pnpm install --frozen-lockfile` → `api:generate` → fails if `web/src/api/generated` changed |
| `e2e` | postgres service → build web → `cd api && mvn -DskipTests package` → run the API (profile `dev`) → create the user via the `cli` profile → Playwright |
| `image` | Docker build of `infra/docker/api.Dockerfile` (needs `api` + `web`), no push |

Note on the `api` job: `api/pom.xml` declares a Spotless `apply` execution **without an explicit
phase** — **verified 2026-11-12: `mvn verify` does NOT run `spotless:apply`** (multiple full
`mvn -B -ntp verify` runs left the working tree without format churn). Run `mvn spotless:apply`
explicitly before committing Java changes; the earlier "may reformat in place" caution was wrong.

## Validation performed during onboarding (2026-10-21, Windows, local machine)

| Command | Result |
|---|---|
| `pnpm --filter @pet/web test` | **Passed** — 2 files, 9 tests |
| `pnpm --filter @pet/web typecheck` | **Passed** — no output |
| `pnpm --filter @pet/web lint` | **Passed** — no output |
| `pnpm --filter @pet/web build:check` | **Passed** — built in 1.26 s; initial JS **122.6 kB gzip** vs the 150 kB budget; total JS 165.2 kB gzip |
| `pnpm --filter @pet/web api:generate` | **Passed** — regenerated client is byte-identical to the committed one (no drift) |

**Not run:** the API build and test suite. The JDK **21.0.9** at
`C:\Program Files\Java\jdk-21\bin\java.exe` works when called by full path, but the default
`java` shim (Oracle `javapath`) hangs and `JAVA_HOME` is unset — set it explicitly before running
Maven 3.9.16 (`C:\Program Files\Maven\apache-maven-3.9.16`). `mvn verify` had not been executed as
of 2026-10-23. Stale Surefire reports from a previous local run exist under
`api/target/surefire-reports` (AuthFlowTest 13/13, UuidV7Test 3/3, OpenApiExportTest 1/1) — they are
historical artifacts, not validation performed in this session.

## Follow-up validation (2026-10-23, Windows, local machine)

| Command | Result |
|---|---|
| `pnpm --filter @pet/web typecheck` | **Passed** — no output |
| `pnpm --filter @pet/web lint` | **Passed** — no output |
| `pnpm --filter @pet/web test` | **Passed** — 2 files, 9 tests |
| `pnpm --filter @pet/web build:check` | **Passed** — initial JS **122.6 kB gzip** (budget 150 kB), total 165.2 kB gzip |
| `pnpm install --frozen-lockfile` (root) | **Passed** — "Scope: all 2 workspace projects", lockfile up to date |
| `pnpm test` (root) | **Passed** — delegated to `@pet/web`, 9/9 tests |
| `pnpm lint` (root) | **Passed** — delegated to `@pet/web` |
| `pnpm --filter @pet-web lint` | **Failed as expected** — "No projects matched the filters" (proved the root-script bug) |

**Run:** `mvn verify` inside `api/` (2026-10-23) with `JAVA_HOME` and `PATH` set as noted in
`known-issues.md` and Docker Desktop running. Result: **BUILD SUCCESS** — 17 tests, 0 failures, 0
errors, 0 skipped. This includes all 13 `AuthFlowTest` tests that previously self-skipped when Docker
was unavailable.

## API suite validation (2026-10-23, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp verify` (Docker running, pre-M1) | **BUILD SUCCESS** — Tests run: 17, Failures: 0, Errors: 0, Skipped: 0 |

Breakdown of the pre-M1 run (kept as historical evidence):
- `AuthFlowTest`: 13/13 passed (Testcontainers-backed PostgreSQL container).
- `UuidV7Test`: 3/3 passed.
- `OpenApiExportTest`: 1/1 passed — regenerated `docs/openapi.json`.

## M1 validation (2026-10-23, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp clean verify` (after the M1 API + tests) | **BUILD SUCCESS** — Tests run: **41**, Failures: 0, Errors: 0, Skipped: 0 (13 auth + 10 categories + 14 transactions + 3 uuid + 1 openapi); `docs/openapi.json` regenerated |
| `pnpm --filter @pet/web api:generate` | **Passed** — client regenerated with the M1 endpoints |
| `pnpm --filter @pet/web typecheck` | **Passed** |
| `pnpm --filter @pet/web lint` | **Passed** — 0 errors, 0 warnings |
| `pnpm --filter @pet/web test` | **Passed** — 2 files, 9 tests |
| `pnpm --filter @pet/web build:check` | **Passed** — initial JS **123.4 kB gzip** (budget 150), total 173.9 kB gzip |

During the M1 work two implementation bugs were found and fixed through the new tests:
1. `findByIdAndUserId(userId, id)` was called with swapped arguments (Spring Data derived queries
   bind positionally) → every nameOf/update/delete in the category and transaction services 404'd.
2. The `totals()` SQL text block ended with `where """` so the appended condition produced
   `wheret.closing_id …` → every `GET /transactions` 500'd.

## M2 validation (2026-10-24, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp clean verify` (after the M2 API + tests) | **BUILD SUCCESS** — Tests run: **62**, Failures: 0, Errors: 0, Skipped: 0 (13 auth + 10 categories + 14 transactions + 9 budgets + 9 today + 3 TodayStatus + 3 uuid + 1 openapi); `docs/openapi.json` regenerated |
| `pnpm --filter @pet/web api:generate` | **Passed** — client regenerated; category DELETE renamed `delete1`→`delete2` (budgets took the ordinal) |
| `pnpm --filter @pet/web typecheck` | **Passed** |
| `pnpm --filter @pet/web lint` | **Passed** — after dropping 3 unnecessary type assertions |
| `pnpm --filter @pet/web test` | **Passed** — 2 files, 9 tests |
| `pnpm --filter @pet/web build:check` | **Passed** — initial JS **124.0 kB gzip** (budget 150), total 179.6 kB gzip |

While calibrating the M2 tests, three failures were fixed in the **test code** (not the
implementation): `Map.of` in a typed lambda context needed `List.<Map<String, Object>>of`; one
test user's email contained a space ("Orang Lain@…") which `normalizeEmail` preserves, so login
failed 401 — renamed to a space-free email; setting `transactions.closing_id` directly violated
the composite FK, so the test inserts the parent `closings` row first.

`mvn verify` needs:
- `JAVA_HOME=C:\Program Files\Java\jdk-21`
- `PATH` including `C:\Program Files\Java\jdk-21\bin` and `C:\Program Files\Maven\apache-maven-3.9.16\bin`
- Docker Desktop running (Testcontainers required Docker).

## M3 validation (2026-10-24, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp clean verify` (after the M3 API + tests) | **BUILD SUCCESS** - Tests run: **77**, Failures: 0, Errors: 0, Skipped: 0 (13 auth + 10 categories + 14 transactions + 9 budgets + 9 today + 3 TodayStatus + 15 summary + 3 uuid + 1 openapi); `docs/openapi.json` regenerated |
| `pnpm --filter @pet/web api:generate` | **Passed** - client regenerated with the M3 `summary` + `table` pairs (no existing names renamed, diff was additions only) |
| `pnpm --filter @pet/web typecheck` | **Passed** - after adding the missing `Label`/`SummaryTableResponse` imports and a segmented-index color fallback |
| `pnpm --filter @pet/web lint` | **Passed** - after moving `segmentColor` into `features/summary/palette.ts` (react-refresh rule) |
| `pnpm --filter @pet/web test` | **Passed** - 3 files, **14 tests** (new `src/lib/dates.test.ts`, 5 tests; one wrong test expectation fixed - 18:00Z is Nov 1 in Jakarta, the code was right) |
| `pnpm --filter @pet/web build:check` | **Passed** - initial JS **124.5 kB gzip** (budget 150), total 183.8 kB gzip |

New API test file: `api/src/test/java/com/fastwork/expense/summary/SummaryFlowTest.java` (15
integration tests: auth, window defaults, KPI/savings rate, share rounding, unclassified rows,
budget scaling, trend fill, INVALID_RANGE, closed-row exclusion, foreign-user invisibility, table
groups + truncation).

## UI pattern pass validation (2026-10-24, Windows, local machine)

"Adopt reference patterns, keep teal" (decision D27): TickProgress component + CSS, PageShell
`tone="hero"` + `hero-teal` gradient, greeting helper, reference-style KPI cards.

| Command | Result |
|---|---|
| `pnpm --filter @pet/web typecheck` | **Passed** - after `displayName` (not `name`) and the CSS-var style cast |
| `pnpm --filter @pet/web lint` | **Passed** |
| `pnpm --filter @pet/web test` | **Passed** - 3 files, **15 tests** (`dates.test.ts` +1 greeting test) |
| `pnpm --filter @pet/web build:check` | **Passed** - initial JS **124.6 kB gzip** (budget 150), total 185.1 kB gzip |

## M4 validation (2026-10-24, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp clean verify` (after the M4 API + tests) | **BUILD SUCCESS** — Tests run: **91**, Failures: 0, Errors: 0, Skipped: 0 (13 auth + 10 categories + 14 transactions + 9 budgets + 9 today + 3 TodayStatus + 15 summary + **14 closing** + 3 uuid + 1 openapi); `docs/openapi.json` regenerated with the 6 closing endpoints |
| `pnpm --filter @pet/web api:generate` | **Passed** — client regenerated; ordinal renumbering: closings took `list`, categories became `list1`, transactions `list2`, budgets `list3` (all five consuming feature files remapped) |
| `pnpm --filter @pet/web typecheck` | **Passed** — after optional-field coercions (`?? 0` / `as string`) in `closing-section.tsx` (generated DTO fields are optional) plus an unused-import fix |
| `pnpm --filter @pet/web lint` | **Passed** — after replacing the preview-defaults `setState`-in-`useEffect` with render-derived fallbacks (`typedFrom`/`typedTo` state + `fromInput`/`toInput` derived from the preview) |
| `pnpm --filter @pet/web test` | **Passed** — 3 files, **15 tests** |
| `pnpm --filter @pet/web build:check` | **Passed** — initial JS **125.3 kB gzip** (budget 150), total JS 187.9 kB gzip |

M4 lesson learned (recorded): method references like `ClosingService::mapRow` resolve ambiguously
against the `JdbcClient` `ResultSetExtractor` overload — 1-arg references pick the wrong overload;
always write `(rs, rowNum) -> mapRow(rs)` explicitly. Also: incremental compiles corrupted once
(`NoClassDefFoundError: TransactionService`) — `clean verify` recovered, no code change needed.

## M5 validation (2026-10-24, Windows, local machine)

| Command | Result |
|---|---|
| `cd api && mvn -B -ntp -Dtest='AuthRateLimitTest,AuthRateLimitDelayTest' test` (first M5-B run) | 4 tests, 1 failure (missing `$.user.` prefix in a `LoginResponse` jsonPath) — fixed, then rerun clean |
| `cd api && mvn -B -ntp clean verify` (after M5-A + M5-B) | **BUILD SUCCESS** — Tests run: **102**, Failures: 0, Errors: 0, Skipped: 0 (13 auth + 10 categories + 14 transactions + 9 budgets + 9 today + 3 TodayStatus + 15 summary + 14 closing + **7 export/import** + **4 rate-limit** + 3 uuid + 1 openapi); `docs/openapi.json` regenerated with `/export/backup.json` + `/import` |
| `pnpm --filter @pet/web api:generate` (after M5-A) | **Passed** — models `backupBudget/backupCategory/backupClosing/backupFile/backupProfile/backupTransaction/importResult` added; functions `exportBackupJson` + `importData`; **no `list*` name shifted** |
| `pnpm --filter @pet/web typecheck` | **Passed** — after shared-closure fixes (unused `rememberInlineCategory` import, `QueryClientLike` structural typing, `noUncheckedIndexedAccess` guard in the flush loop) |
| `pnpm --filter @pet/web lint` | **Passed** (0 problems) — after `eslint --fix` for unnecessary assertions, memory-storage `Promise.resolve` forms, and `react-refresh` allowExportNames gaining `useOutboxSync`/`useIsOffline` |
| `pnpm --filter @pet/web test` | **Passed** — 4 files, **25 tests** (15 old + 10 new outbox helper tests) |
| `pnpm --filter @pet/web build:check` | **Passed** — initial JS **128.7 kB gzip** (budget 150) |
| Restore drill: `docker compose exec -e RCLONE_REMOTE= backup /bin/sh /scripts/backup.sh` | **Passed** — fresh `pg-20261024T065017Z.dump.age` (24K) created from the live Compose stack |
| Restore drill: `docker compose exec -e RESTORE_DB=restore_drill backup /bin/sh /scripts/restore.sh …dump.age` | **Passed** — decrypted + `pg_restore` into `restore_drill`; `users=1`, `flyway_schema_history=2`, `transactions=0` verified; drill DB dropped afterwards |
| Restore refusal: `-e RESTORE_DB=expense restore.sh …` against the **rebuilt** backup image | **Passed** — "Menolak restore ke database aktif 'expense'", exit 1 |

M5 lessons learned (recorded): (1) pgjdbc cannot bind `Instant` directly — wrap with
`OffsetDateTime.ofInstant(instant, ZoneOffset.UTC)` (the `ts()` helper in `ImportService`); (2) the
`closings` table has no `created_at` — order by `closed_at asc, id asc` there; (3) the pre-M5
`personal-expense-backup` **image was stale** (an older `restore.sh` whose guard was a warning, not
a refusal) — after `docker compose build backup` the current refusal works; always rebuild before
drills; (4) `infra/backups/pg-20261023T153651Z.dump` is a 0-byte plaintext leftover from a failed
older run (gitignored; harmless but untidy).

## E2E run (2026-10-24) — Playwright against the live Compose stack

First local run of `web/e2e/auth.spec.ts`, enabled by the still-running Compose stack
(caddy serving `web/dist` at `http://localhost`, api healthy):

| Command | Result |
|---|---|
| `docker compose … run --rm api --spring.profiles.active=cli create-user e2e-drill@invalid.local --password …` | **Passed** — disposable user created (`run`, NOT `exec`; `exec` hits the "Port 8080 was already in use" failure inside the running container) |
| `$env:PET_EMAIL='e2e-drill@invalid.local'; $env:PET_PASSWORD='…'; pnpm --filter @pet/web e2e` | **Passed — 3/3** (mobile-chrome, one worker, 7.1 s total): login happy path from `/`, wrong-password rejection ("Email atau password salah"), profile email visible on `/pengaturan` |
| Cleanup psql into `db` | **Passed** — deleted the user's `spring_session`/`spring_session_attributes` (`principal_name` column in this Spring Session version) rows and the user; `users` back to the single owner row; api/db still healthy after |

Notes: non-owner e2e traffic never touches the owner account; the wrong-password test also runs
against the disposable email only. The password never entered memory or the repo. Rate-limit
buckets were irrelevant (4 attempts total, in-memory). Browser binaries were already installed
(`chromium-1248`).

## Passkey frontend validation (2026-10-31, Windows, local machine)

Batch konsumsi passkey di `web/` (lihat `task-history.md` "Passkey di frontend"). Dijalankan
langsung via binary `node node_modules/...` dari `web/` karena shim `pnpm` di mesin ini rusak
(authority `nvm\.shim\pnpm.exe` tak dikenal shell, `corepack pnpm` hang):

| Langkah | Perintah | Hasil |
|---|---|---|
| Typecheck | `node .\node_modules\typescript\bin\tsc -b --noEmit` | OK, 0 error |
| Lint | `node .\node_modules\eslint\bin\eslint.js .` | bersih |
| Unit | `node .\node_modules\vitest\vitest.mjs run` | **9 file, 67/67 tes** |
| Build + budget | `tsc -b` + `node .\node_modules\vite\bin\vite.js build` + `node scripts\check-bundle-size.mjs` | **initial JS 135,6 kB gzip** (budget 150) |
| Visual QA | spawn `vite.cmd` manual lalu `node .\node_modules\@playwright\test\cli.js test --config playwright.visual.config.ts` (`reuseExistingServer`) | **20/20** — settings & smoke login lulus; screenshot `tests/visual/out/settings-closing.png` memastikan kartu Passkey rapi di antara Akun dan Keluar |

E2E live (`web/e2e`) tidak dijalankan di sesi ini (butuh stack Compose + kredensial
`PET_EMAIL`/`PET_PASSWORD`); API suite passkey tervalidasi sesi sebelumnya (488, bagian di atas).

## OTP email (Brevo) validation (2026-11-06, Windows, local machine)

Catatan lingkungan: shim `pnpm` tetap rusak, tetapi `corepack pnpm ...` **berfungsi normal** di
sesi ini (tidak hang seperti catatan passkey 2026-10-31) — dipakai untuk semua perintah web.
Peringatan git: jangan jalankan `git` dari dalam `api/` (nested repo deploy-mirror, lihat
`known-issues.md`).

| Langkah | Perintah | Hasil |
|---|---|---|
| API suite | `cd api && mvn -B -ntp verify` (butuh Docker Desktop) | **514/514 tes**; regenerasi `docs/openapi.json` ter-commit |
| JaCoCo gate | bagian verify | LINE **0.99664** (gate 0.996), BRANCH **0.97964** (gate 0.979) — tidak perlu ubah gate/komentar pom (2 baris catch `sha256Hex` sudah tercaup run ini) |
| Kontrak Orval | `corepack pnpm --filter @pet/web api:generate` | hanya additive (`forgotPassword` + model) — **nol renaming ordinal** (list1–4/delete1–3/upsert(1) tetap) |
| Web typecheck | `corepack pnpm --filter @pet/web typecheck` | 0 error |
| Web lint | `corepack pnpm --filter @pet/web lint` | bersih |
| Web unit | `corepack pnpm --filter @pet/web test` | **9 file, 67/67 tes** |
| Web build + budget | `corepack pnpm --filter @pet/web build:check` | initial JS **135,6 kB gzip** (budget 150) |

E2E dan visual QA tidak dijalankan di sesi OTP ini (reset-page bukan target mockup; alur live OTP
menunggu kredensial Brevo prod).

## Known gaps in coverage

- No unit tests for React components, the auth provider, or the router (DOM flows
  covered only by Playwright specs for auth). The mutator has `mutator.test.ts` since 2026-10-31.
- Passkey UI: `passkey-section.tsx` dan tombol login passkey hanya ter-render pada visual smoke
  (tanpa asersi `data-qa` khusus); ceromoni `navigator.credentials` tidak teruji di jsdom —
  yang teruji adalah lapisan murni `webauthn.test.ts` (encode/parse/serialisasi/error).
  Drill live end-to-end (daftar passkey di HP + login) belum perlu dilakukan.
- Closing/export is covered by the API suite (14 tests, **including POI-based export parsing**),
  but the web `ClosingSection` (close/reopen/delete-data/download) still has no Vitest/Playwright
  coverage. The Summary page and budget dialog likewise.
- The M5 web outbox/backup UI (form offline path, badges, settings cards) has no Vitest/Playwright
  coverage — the queue/flush helpers are unit-tested (`outbox.test.ts`), the integration paths are
  covered by API tests + manual reasoning only.
- E2E (`web/e2e/auth.spec.ts`) ran locally 2026-10-24 against the live Compose stack with a
  disposable CLI user (3/3; see the section above) — but it is not part of any automated local
  loop; it needs the Compose stack up and per-run disposable credentials.
- The web `category-flow` (list/create/archive) has no Vitest test; it is covered only via the API
  integration tests plus manual reasoning.
- The category-filtered transaction list (`categoryId` query param) has no dedicated test.

## Consistency audit (2026-10-21, second pass)

Re-verified against source, without re-running onboarding:
- Test counts: `AuthFlowTest` = 13 `@Test`, `UuidV7Test` = 3, `OpenApiExportTest` = 1,
  `web/e2e/auth.spec.ts` = 3 specs, Vitest = 2 files / 9 tests.
- **No root `pom.xml` exists** → `mvn -pl api verify` is not a valid command. This caused the CI
  `api` job defect recorded in `known-issues.md`; it was fixed on 2026-10-23
  (`cd api && mvn -B -ntp verify`). The `e2e` job already did it correctly with `cd api && mvn …`.
- Dependency versions were re-read from `pnpm-lock.yaml`; `react-router` resolves to **8.4.0**
  (not v7) — `tech-stack.md` was corrected.
