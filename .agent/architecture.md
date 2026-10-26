# Architecture — personal-expense

## Top-level shape

Two independent build systems in one repository (not a single unified build):

```
api/   Maven + Spring Boot 3.5 (Java 21)  →  JAR
web/   pnpm workspace package "@pet/web"    →  static SPA (dist/)
infra/ Docker Compose (postgres + api + caddy + backup)
docs/  specification + generated OpenAPI contract
```

`pnpm-workspace.yaml` lists only `web`. `api/` is **not** a pnpm workspace package and has no
root-level npm script — the root `package.json` scripts all delegate to `@pet/web`
(`pnpm --filter @pet/web ...`).

## Runtime topology (production)

```
Phone/laptop browser (PWA)
   │ HTTPS, cookie session PET_SESSION + XSRF-TOKEN cookie → X-XSRF-TOKEN header
   ▼
Caddy 2 (TLS via ACME, sslip.io domain)
   ├── /api/*      → reverse_proxy api:8080
   ├── /actuator/* → reverse_proxy api:8080
   └── /*          → static /srv (web/dist) with SPA fallback to index.html
   ▼
Spring Boot API (web MVC, virtual threads)
   │  Spring Data JPA + Hibernate (ddl-auto=validate)
   ▼
PostgreSQL 17 (Flyway migrations + SPRING_SESSION tables)
```

Source: `infra/docker-compose.yml`, `infra/caddy/Caddyfile`, `infra/docker/api.Dockerfile`.

## API module boundaries (package-by-feature)

Root package `com.fastwork.expense` (`api/src/main/java/com/fastwork/expense/`):

| Package | Responsibility | Key files |
|---|---|---|
| `auth` | Login, logout, change password, password reset (one-time code) | `AuthController`, `AuthService`, `LoginRequest`, `LoginResponse`, `PasswordResetService`, `ResetPasswordRequest` |
| `observability` | JSON logging, request correlation (`X-Request-Id`), MDC user context, service slow-op aspect | `RequestCorrelationFilter`, `UserContextMdcFilter`, `LoggingAspect`, `MonolithModuleJsonProvider`, `ObservabilityProperties`, `logback-spring.xml` (D38) |
| `user` | Profile, user entity, current-user lookup | `UserController`, `UserService`, `User`, `UserRepository`, `PetPrincipal`, `PetUserDetailsService`, `CurrentUserService` |
| `category` | Categories & income sources CRUD (M1) | `CategoryController`, `CategoryService`, `Category`, `CategoryRepository`, `CategoryResponse`, `CreateCategoryRequest`, `UpdateCategoryRequest` |
| `transaction` | Transactions: keyset list + totals, idempotent upsert, patch, delete (M1) | `TransactionController`, `TransactionService` (JdbcClient native SQL), `Transaction`, `TransactionRepository`, `TransactionSort`, `TransactionResponse`, `TransactionPage`, `TransactionTotals`, `UpsertTransactionRequest`, `UpdateTransactionRequest` |
| `common` | Cross-cutting: errors, OpenAPI metadata, UUIDv7, enums, CORS, converters | `ApiError`, `ApiException`, `GlobalExceptionHandler`, `OpenApiConfig`, `UuidV7`, `TxType`, `TxTypeConverter`, `WebConfig` |
| `config` | Spring Security, custom JDBC types, CSRF handler | `SecurityConfig`, `SpaCsrfTokenRequestHandler`, `CitextJdbcType`, `PostgresEnumJdbcType`, `PostgresOpaqueTextJdbcType` |
| `ops` | Public health endpoint | `OpsController` |
| `cli` | Admin CLI (profile `cli`) | `CliCommandRunner` |
| `budget` | Budgets per expense category: idempotent upsert, join list, delete (M2) | `BudgetController`, `BudgetService` (JdbcClient native SQL join), `Budget`, `BudgetRepository`, `BudgetPeriod`, `BudgetPeriodConverter`, `BudgetResponse`, `UpsertBudgetRequest` |
| `today` | "Hari Ini" aggregation: daily limit status + per-category daily budget spend (M2) | `TodayController`, `TodayService` (JdbcClient native SQL), `TodayResponse`, `TodayCategory`, `TodayStatus` |
| `summary` | Summary & dashboard aggregation: KPI, largest-remainder shares, budget-vs-actual, trend, grouped table (M3) | `SummaryController`, `SummaryService` (JdbcClient native SQL), 9 DTO records (`SummaryResponse`, `SummaryKpi`, `CategoryShare`, `BudgetActualRow`, `TrendPoint`, `TableRow`, `TableGroup`, `TableTotals`, `SummaryTableResponse`) |
| `closing` | Close period, Excel archive export, reopen, delete-data (M4) | `ClosingController`, `ClosingService` (JdbcClient native SQL, `@Transactional` close), `ClosingExcelWriter` (POI SXSSF), DTOs `ClosingRecord`, `ClosingPreview`, `ClosePeriodRequest`, `ClosingExport` (+ `ExportRow`/`CategorySubtotal`) |
| `export` | `backup.json` export + idempotent merge import (M5-A) | `ExportController` (GET `/export/backup.json`, POST `/import`), `ExportService` (JdbcClient readOnly reads), `ImportService` (@Transactional merge), records `BackupFile` (+ 5 nested row records), `ImportResult` |
| `receipt` | Scan struk: foto → OCR Tesseract CLI → parse heuristik (2026-10-25, D35) | `ReceiptScanController` (POST `/receipts/scan` multipart), `ReceiptScanService`, `ReceiptParser` (pure), `TextExtractor`/`TesseractTextExtractor` (ProcessBuilder, `ind+eng --psm 6`, 25 s), `ReceiptProperties` (`app.receipt.*`), `ReceiptOcrException`, `ReceiptScanResponse` |
| `auth/auth` extra | Login rate limiter (M5-B) | `LoginRateLimiter` (in-memory Bucket4j, `@ConfigurationProperties app.rate-limit`) — consumed by `AuthService.login` |

Pattern per feature: `controller → service → repository`, DTOs as Java `record`s, validation with
Jakarta Bean Validation. The JPA pattern covers `users`, `categories`, `transactions`, `budgets`
(persistence); **list/aggregation/upsert-delicate paths** deliberately use `JdbcClient` native SQL
(`TransactionService`, `BudgetService`, `TodayService`) because keyset tuples, `ON CONFLICT`
upserts and enum casts are awkward in JPQL.

## Web module boundaries

```
web/src/
├── main.tsx              entry: registerSW → createRoot → AppProviders → RouterProvider
├── app/                  router.tsx, providers.tsx, outbox-sync-provider.tsx (M5), lazy-pages.ts
├── api/                  mutator.ts (hand-written fetch wrapper) + generated/ (Orval)
├── features/             auth, today (real page), budgets (dialog), transactions (list + form), categories, summary (M3 + §6.1 Dashboard re-skin), insights (baru, §6.2), goals (baru, §6.3), receipts (scan struk, baru), settings (+ closing/backup/outbox sections), not-found
├── components/           layout/ (app-shell 5-item nav → LiquidTabBar (liquid/melting socket, tab-navigation-revisi.md), page: PageShell tone="hero" hero-gradient), ui/ (button, card, input, label, loader, states, tick-progress, icon-button, pill, badge, icon-circle, list-row, skeleton, hexagon-icon), charts/ (spending-area-chart), cache-notice.tsx (M5), toast.tsx
├── lib/                  cn, format, parse-amount, persist, query-client, strings, uuid-v7, dates (M3), outbox (M5), periods, series, goals-store, category-icon, normalize-photo, use-theme-color
├── mocks/                §10.1 data mock (hanya test/QA visual)
├── assets/               goals-hero.svg (ilustrasi orisinal §6.3)
├── styles/index.css      Tailwind v4 theme tokens
└── test/setup.ts         Vitest setup (jest-dom, matchMedia stub)
```

Path alias `~/*` → `web/src/*` (`web/tsconfig.app.json` + `web/vite.config.ts`).
The XLSX archive download bypasses `petMutator` entirely: `lib/download-closing.ts` does a plain
cookie `fetch` and saves the response as an `<a download>` blob.

## Web M1/M2 UX structure

- Routes (sejak re-skin 2026-10-24, D32): `/` = **Hari Ini** (struktur §6.1 penuh sejak follow-up
  hari yang sama: hero-gradient band, header nama + Sparkles + avatar, sapaan `greetingPart()`,
  kartu "Sisa hari ini" radius-xl shadow-card + Badge status + TickProgress, budget rows &
  transaction rows ala baris §6.1; responsif md 2 kolom `1.05fr/0.95fr`, max-w 1120 lg),
  `/transaksi` (list + filters + totals + load-more), `/kategori` (categories/sources + budget chips →
  `features/budgets/budget-dialog`), `/ringkasan` = **Dashboard §6.1** (hero gradient band ±360px,
  header nama + Sparkles→`/insights` + avatar inisial→`/pengaturan`, sapaan, kartu Total Balance
  240px dengan pill periode → bottom-sheet + `SpendingAreaChart` dari `trend` API, Income/Expense
  131px, Spending Overview grid `36|84|1fr|40`; plus sisa fitur v5: donut share, budget vs actual,
  tren, grouped table via `features/summary/charts.tsx`), **`/insights` §6.2** (insight card 310px
  + suggestion rows 84px, konten dihitung `features/insights/rules.ts` D33), **`/goals` §6.3**
  (hero sky 276px + container −28px + goal item 134px + Add Goal 60px; `lib/goals-store.ts`
  localStorage D34), FAB → `/transaksi?add=1`.
- `features/transactions/transaction-form.tsx` is a mount/unmount dialog used for quick-add and
  edit (`onSaved` optional callback for host pages); it generates UUIDv7 ids (`lib/uuid-v7.ts`) for
  new transactions, keeps chips of the type-matched categories, supports inline category creation, a
  "Kemarin" date chip, thousand-aware amount parsing (`lib/parse-amount.ts`) and undo
  (delete-after-add, re-PUT-after-delete) via the generated `upsert`/`_delete` functions.
- `features/budgets/budget-dialog.tsx` creates/updates/deletes budgets (`upsert1`/`delete1`)
  with a delete-undo that re-PUTs the previous payload; `TodayService` consumption keys are
  invalidated by prefix (`getTodayQueryKey()` → `['/api/v1/today']`).
- List pagination: the first page comes from the Orval `useList2` query; "Muat lagi" appends pages
  fetched through a small local fetch helper (`fetchListPage`), keyed by the active filter; all M1
  mutations invalidate `getList2QueryKey()`/`getList1QueryKey()` (names per the M4 renumbering —
  see `api-reference.md`).
- `features/settings/closing-section.tsx` (M4) renders two cards — "Tutup periode & arsip" (range
  defaults from the `preview` query; confirm dialog lists the period, `txCount`, income/expense/net)
  and "Riwayat arsip" (download via `lib/download-closing.ts`, reopen, delete-data with mandatory
  `HAPUS` confirmation). Mutations invalidate the closings/preview keys plus the
  transactions/budgets/today/summary keys so all running views refresh.
- `features/settings/backup-section.tsx` (M5-A) — "Cadangan & Data": download builds a Blob from the
  typed `exportBackupJson()` response (D29) and import reads a `.json` file input → version check →
  ConfirmDialog with detected counts → `importData` + blanket invalidate.
- `features/settings/outbox-section.tsx` (M5-C) — "Sinkronisasi Offline": status from
  `useOutboxSync()` (count, online/offline chip, lastSync), manual flush, and a confirm-guarded
  queue clear writing `saveOutboxEntries([])`.
- `app/outbox-sync-provider.tsx` (M5-C) sits inside `AppProviders` (after `ToastProvider`) and owns
  the auto-flush triggers plus the context/hook; `components/cache-notice.tsx` renders the offline
  "Data per <waktu>" banner and the row badge.
- `features/receipts/scan-page.tsx` (`/scan`, 2026-10-25): file input `capture="environment"` →
  `normalize-photo.ts` (≤1600px JPEG) → `POST /receipts/scan` (generated `scan`) → confidence ≥60
  auto-saves via `upsert` (client UUIDv7, EXPENSE, no category) else prefilled confirm form; error
  states offer "Coba lagi"/"Isi manual". Entry points: camera IconButton in the Transaksi header
  and the "Transaksi hari ini" section title on Hari Ini.

## Data flow (browser → server)

1. Orval-generated functions in `web/src/api/generated/pet.ts` call the custom mutator
   `petMutator` (`web/src/api/mutator.ts`).
2. The mutator adds `X-XSRF-TOKEN` (raw value of the `XSRF-TOKEN` cookie) for unsafe methods,
   sends `credentials: 'include'`, parses non-2xx into `ApiError` and network failures into
   `NetworkError`.
3. `API_BASE_URL` comes from `VITE_API_BASE_URL` and defaults to `''` (same-origin). In dev, Vite
   proxies `/api` to `PET_API_TARGET` (default `http://localhost:8080`) — `web/vite.config.ts:51-56`.
4. Server validates the session cookie and CSRF header, then dispatches to the controller.
5. Responses are cached by TanStack Query and persisted to IndexedDB (`web/src/lib/persist.ts`,
   key `pet:react-query-cache`, 24 h max age).
6. M5: write mutations that fail with `NetworkError` are additionally queued in `web/src/lib/outbox.ts`
   (IndexedDB key `pet:outbox`) and replayed ordered by `app/outbox-sync-provider.tsx`; queued rows
   live in the query cache with `pendingSync`.

## Contract pipeline (must stay in sync)

`api` (springdoc code-first) → `docs/openapi.json` → `web/src/api/generated/**` (Orval 7, react-query
client, fetch http client).

- `docs/openapi.json` is regenerated by `api/src/test/java/com/fastwork/expense/contract/OpenApiExportTest.java`
  (profile `openapi`, writes `../docs/openapi.json`, strips the `servers` block for determinism).
- `web/src/api/generated/**` is regenerated by `pnpm --filter @pet/web api:generate`.
- CI fails on drift in either direction (`.github/workflows/ci.yml` jobs `api` and `contract`).
  The `api` job runs `cd api && mvn -B -ntp verify` (fixed 2026-10-23; it previously ran
  `mvn -B verify` from the repository root, where no `pom.xml` exists).
- `web/src/api/generated` is intentionally committed (see the note in `.gitignore`).

## Session & auth flow

- `SecurityConfig` (`api/src/main/java/com/fastwork/expense/config/SecurityConfig.java`): session cookie `PET_SESSION`
  (HttpOnly, SameSite=Lax, Secure by default via `SESSION_COOKIE_SECURE`), `IF_REQUIRED` session
  policy, session fixation → `changeSessionId()`, request cache disabled, Spring form-login /
  httpBasic / logout disabled (custom JSON login + custom logout endpoint).
- Security context is stored in the HTTP session and persisted to PostgreSQL via Spring Session JDBC
  (`SPRING_SESSION` tables from `V2__spring_session.sql`), 30-day timeout.
- CSRF: `CookieCsrfTokenRepository.withHttpOnlyFalse()`; the custom
  `SpaCsrfTokenRequestHandler` accepts the **raw** cookie value in the `X-XSRF-TOKEN` header
  (Spring's default `Xor` handler would not match).
- Password hashing: `Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()` (Argon2id, needs the
  BouncyCastle dependency).
- `userId` always comes from `SecurityContext` via `CurrentUserService.principal()`, never from the
  request body.

## Environment note

`web/dist` is a build artifact served by Caddy; it is gitignored. `api/target` holds Maven output.
