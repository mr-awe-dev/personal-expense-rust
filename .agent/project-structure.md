# Project Structure — personal-expense

Repository-relative paths only. Files not listed are either trivial or build output.

## Root

| Path | Purpose |
|---|---|
| `package.json` | pnpm root manifest; scripts delegate to `@pet/web`; `packageManager: pnpm@10.15.0`; `engines.node >=20.19` |
| `pnpm-workspace.yaml` | Workspace packages: `web` only; `onlyBuiltDependencies: [esbuild, workbox-build]` |
| `pnpm-lock.yaml` | **Authoritative** workspace lockfile (lockfileVersion 9.0; importers `.` and `web`) |
| `opencode.json` | OpenCode config (`instructions: [".agent/README.md"]`, provider Qwen via env var) — **gitignored & untracked since commit `74ebe2b`**, never commit it |
| `AGENTS.md` | Repository-wide agent workflow (mandatory steps for every task) |
| `SETUP.md`, `FIRST-RUN-ONBOARDING-PROMPT.md`, `START-NEW-CHAT-PROMPT.md` | Agent-kit documentation |
| `.editorconfig` | 2-space/LF everywhere; Java 4-space, max line 120; MD keeps trailing whitespace |
| `.gitattributes` | `* text=auto eol=lf`; binary for png/jpg/ico/woff2/xlsx |
| `.gitignore` | Ignores `node_modules/`, `web/dist`, `web/dev-dist`, `web/pnpm-lock.yaml`, `api/target`, `api/logs`, `*.log`, `.env`, `.env.*` (except `.env.example`), `*.key`, `*.pem`, `*.age`, `*.dump`, and everything under `infra/backups/` except `.gitkeep` |
| `.agent/` | Persistent project memory (this directory) |

## `api/` — Spring Boot API (Maven)

| Path | Purpose |
|---|---|
| `api/pom.xml` | Spring Boot 3.5.16 parent, Java 21, Spring Security/JPA/Validation/Actuator/Session-JDBC, Flyway, springdoc 2.8.17, BouncyCastle 1.81, **Bucket4j-core 8.10.1 (M5)**, Testcontainers; Spotless (google-java-format AOSP) |
| `api/mvnw`, `api/mvnw.cmd`, `api/.mvn/wrapper/maven-wrapper.properties` | Maven wrapper pinned to Maven 3.9.16 |
| `api/src/main/java/com/fastwork/expense/ExpenseApplication.java` | Spring Boot entry point |
| `api/src/main/java/com/fastwork/expense/{auth,user,category,transaction,budget,today,summary,closing,export,receipt,common,config,ops,cli}/` | Feature packages (see `architecture.md`) |
| `api/src/main/java/com/fastwork/expense/receipt/` | Scan struk (2026-10-25, D35): `ReceiptScanController` (POST `/receipts/scan`, multipart), `ReceiptScanService` (validasi + temp-file + parse), `ReceiptParser` (heuristik murni), `TextExtractor`/`TesseractTextExtractor` (CLI tesseract `ind+eng --psm 6`), `ReceiptProperties` (`app.receipt.*`), `ReceiptOcrException`, `ReceiptScanResponse` |
| `api/src/main/java/com/fastwork/expense/export/` | M5-A: `ExportController` (GET `/export/backup.json` + POST `/import`), `ExportService`, `ImportService`, `BackupFile`(+nested records), `ImportResult` |
| `api/src/main/java/com/fastwork/expense/auth/LoginRateLimiter.java` | M5-B: in-memory Bucket4j login limiter (`app.rate-limit.*`) consumed by `AuthService` |
| `api/src/main/resources/application.yml` | Base config: datasource, JPA, Flyway, session, Jackson, server, actuator, springdoc, `app.security`, `app.cors`, `app.rate-limit` (M5) |
| `api/src/main/resources/application-{dev,prod,test,openapi,cli}.yml` | Spring profiles |
| `api/src/main/resources/db/migration/V1__core_schema.sql` | Users, categories, budgets, closings, transactions, enums, indexes |
| `api/src/main/resources/db/migration/V2__spring_session.sql` | `SPRING_SESSION` + `SPRING_SESSION_ATTRIBUTES` |
| `api/src/test/java/com/fastwork/expense/PostgresIntegrationTest.java` | Testcontainers `postgres:17-alpine` base class (`disabledWithoutDocker = true`); container started once per JVM in a static block |
| `api/src/test/java/com/fastwork/expense/auth/AuthFlowTest.java` | Auth/profile integration tests (13) |
| `api/src/test/java/com/fastwork/expense/category/CategoryFlowTest.java` | Category flow integration tests (10, M1) |
| `api/src/test/java/com/fastwork/expense/transaction/TransactionFlowTest.java` | Transaction flow integration tests (14, M1) |
| `api/src/test/java/com/fastwork/expense/budget/BudgetFlowTest.java` | Budget flow integration tests (9, M2) |
| `api/src/test/java/com/fastwork/expense/today/{TodayFlowTest,TodayStatusTest}.java` | Today integration tests (9) + status unit tests (3, M2) |
| `api/src/test/java/com/fastwork/expense/summary/SummaryFlowTest.java` | Summary integration tests (15, M3) |
| `api/src/test/java/com/fastwork/expense/closing/ClosingFlowTest.java` | Closing integration tests (14, M4: preview/close/export-reopen/delete-data) |
| `api/src/test/java/com/fastwork/expense/export/ExportImportFlowTest.java` | Backup export/import integration tests (7, M5-A: roundtrip, merge, rejects, rollback) |
| `api/src/test/java/com/fastwork/expense/receipt/ReceiptParserTest.java` | Parser heuristik unit tests (15, 2026-10-25) |
| `api/src/test/java/com/fastwork/expense/receipt/ReceiptScanFlowTest.java` | Scan flow integration tests (8, 2026-10-25; `@MockitoBean TextExtractor`, MockMvc multipart) |
| `api/src/test/java/com/fastwork/expense/auth/{AuthRateLimitTest,AuthRateLimitDelayTest}.java` | Rate-limit tests (3 + 1, M5-B: window 429 + Retry-After, per-email, delay) |
| `api/src/test/java/com/fastwork/expense/common/UuidV7Test.java` | UUIDv7 unit tests (3) |
| `api/src/test/java/com/fastwork/expense/contract/OpenApiExportTest.java` | Writes `docs/openapi.json` (profile `openapi`) |

## `web/` — PWA (package `@pet/web`)

| Path | Purpose |
|---|---|
| `web/package.json` | Scripts: `dev`, `build`, `build:check`, `typecheck`, `lint`, `format`, `test`, `e2e`, `api:generate` |
| `web/vite.config.ts` | React + Tailwind v4 + PWA plugins; dev proxy `/api`; Vitest config (jsdom, threads) |
| `web/index.html` | HTML shell, `viewport-fit=cover`, `#root` |
| `web/src/main.tsx` | Browser entry point |
| `web/src/app/router.tsx` | `createBrowserRouter` route tree |
| `web/src/app/providers.tsx` | `PersistQueryClientProvider` → `AuthProvider` → `ToastProvider` → `OutboxSyncProvider` (M5) |
| `web/src/app/outbox-sync-provider.tsx` | M5: flush triggers (online/focus/interval) + `useOutboxSync()` context |
| `web/src/app/lazy-pages.ts` | `React.lazy` wrappers for every route page |
| `web/src/api/mutator.ts` | Hand-written fetch wrapper (CSRF, credentials, error classes) |
| `web/src/api/generated/` | Orval output — **do not hand-edit**; regenerate with `api:generate` |
| `web/src/features/auth/` | `auth-provider.tsx`, `login-page.tsx`, `require-auth.tsx`, `redirect-if-authenticated.tsx` |
| `web/src/features/categories/categories-page.tsx` | Category/income-source management (list + inline create + rename/archive/delete) with budget chips → budget dialog on expense rows (M1+M2) |
| `web/src/features/budgets/budget-dialog.tsx` | Budget create/update/delete dialog (period, amount, description; delete + re-PUT undo) (M2) |
| `web/src/features/today/today-page.tsx` | "Hari Ini": daily-limit card (progress + status chip), daily-budget rows, today's transactions (edit/delete/undo), `DailyLimitDialog` → `PATCH /me {dailyLimit}` (M2) |
| `web/src/features/transactions/transactions-page.tsx` | Transaction list: filters (type/from/to/q), sort, totals row, keyset "Muat lagi", delete + undo (M1) |
| `web/src/features/transactions/transaction-form.tsx` | Quick-add/edit dialog: type toggle, category chips, inline category create, UUIDv7 id, undo; optional `onSaved` callback (M1+M2) |
| `web/src/features/summary/` | `summary-page.tsx` (M3 + §6.1 Dashboard re-skin 2026-10-24: hero, balance card 240px + SpendingAreaChart, metric cards, Spending Overview, plus donut/budget/tren/tabel v5), `charts.tsx` (hand-rolled SVG Donut + TrendChart), `palette.ts` (kategori tones §3) |
| `web/src/features/insights/` | §6.2 (baru): `insights-page.tsx` (insight card 310px + suggestion rows 84px), `rules.ts` (+`rules.test.ts`) — headline/suggestion dihitung dari data nyata (D33) |
| `web/src/features/goals/` | §6.3 (baru): `goals-page.tsx` (hero sky + container −28 + goal items + Add Goal), `goal-dialog.tsx` (create/edit/delete) |
| `web/src/features/receipts/scan-page.tsx` | Scan Struk (`/scan`, 2026-10-25): dropzone kamera → OCR stub/nyata → auto-simpan (confidence ≥60) atau form konfirmasi; entry via ikon kamera di Transaksi & Hari Ini |
| `web/src/features/settings/closing-section.tsx` | M4 archive section: close-period card (preview + range + confirm dialog) and history card (download via `lib/download-closing.ts`, reopen, delete-data with mandatory `HAPUS` confirm) |
| `web/src/features/settings/backup-section.tsx` | M5-A "Cadangan & Data": `exportBackupJson()` blob download + file-input import with version check & confirm |
| `web/src/features/settings/outbox-section.tsx` | M5-C "Sinkronisasi Offline": status/online chip, manual flush, confirm-guarded queue clear |
| `web/src/components/cache-notice.tsx` | M5: `OfflineCacheNotice` ("Data per <waktu>") + `OfflineBadge` row chip |
| `web/src/features/{settings,not-found}/` | Route pages (settings placeholder) |
| `web/src/components/layout/` | `app-shell.tsx` (skip link, FAB → `/transaksi?add=1`, bottom nav with Kategori), `page.tsx` (`PageShell`, `PlaceholderNotice`) |
| `web/src/components/ui/` | `button.tsx` (pill, variant primary size inline 46/full 60), `card.tsx` (radius xl/lg/md, tone surface/muted, tanpa border), `input.tsx` (pill bg-muted), `label.tsx`, `loader.tsx`, `states.tsx`, `tick-progress.tsx` (§9.2 clip-path, vars `--c`/`--p`), `icon-button.tsx` (50×50 tone onHero/default), `pill.tsx` (Pill + PillButton h30 + tap 44 ::after), `badge.tsx`, `icon-circle.tsx` (7 tone, ikon 50% diameter), `list-row.tsx`, `skeleton.tsx`, `hexagon-icon.tsx` (custom SVG §8), `date-wheel-picker.tsx` (wheel 3 kolom Hari/Bulan/Tahun, snap + keyboard) |
| `web/src/components/date-range-sheet.tsx` | Bottom-sheet rentang tanggal (preset chip + tab Dari/Sampai + DateWheelPicker) — filter Transaksi |
| `web/src/components/charts/` | `spending-area-chart.tsx` (§9.1: layer area CSS tekstur + clipPath objectBoundingBox + garis non-scaling-stroke 1.75) |
| `web/src/components/toast.tsx` | Toast provider/hook (`useToast`) |
| `web/src/lib/` | `cn.ts`, `dates.ts` (Intl timezone math + ISO-week Monday, M3), `periods.ts` (resolveRange/previousRange untuk Dashboard & Insights), `category-icon.ts` (heuristik ikon kategori + inisial avatar, Dashboard/Hari Ini/Scan), `normalize-photo.ts` (createImageBitmap+canvas → JPEG ≤1600px sebelum upload scan), `download-closing.ts` (XLSX blob download, M4), `outbox.ts` (+`outbox.test.ts`, M5: `pet:outbox` queue, flush, optimistic helpers), `series.ts` (+`series.test.ts`, §9.1 mock anchors/normalize/downsample), `goals-store.ts` (+`goals-store.test.ts`, D34 localStorage `pet.goals.v1`), `use-theme-color.ts` (§3.3 meta per rute), `format.ts`, `parse-amount.ts`, `persist.ts`, `query-client.ts`, `strings.ts`, `uuid-v7.ts` |
| `web/src/mocks/` | `index.ts` — §10.1 data mock (hanya test/QA visual, bukan runtime) |
| `web/src/assets/` | `goals-hero.svg` — ilustrasi hero Goals **orisinal** (placeholder SVG, bukan karakter referensi) |
| `web/src/styles/index.css` | §3 tokens (hex) + §3.4 shadcn mapping + `@theme` Tailwind v4 (14 token tipografi §3.1, radius, shadow) + utilities `hero-gradient`/`sky-gradient`/`tap-target`/`safe-bottom` + `.tick`/`.chart-area`/`.skeleton`; font `@fontsource-variable/plus-jakarta-sans` |
| `web/src/test/setup.ts` | Vitest setup |
| `web/src/lib/{format,parse-amount,dates,series,goals-store}.test.ts`, `web/src/features/insights/rules.test.ts` | Vitest unit tests (43 total, 7 files) |
| `web/src/lib/outbox.test.ts` | Vitest unit tests for the outbox helpers (10, M5-C; memory storage injection) |
| `web/e2e/auth.spec.ts` | Playwright specs (login, wrong password, settings profile) |
| `web/playwright.config.ts` | Pixel 7 device, `PET_BASE_URL` (default `http://localhost`), `testDir: ./e2e` |
| `web/playwright.visual.config.ts` | §13 QA visual: 390×844, dsf2, reducedMotion, webServer `pnpm dev` |
| `web/tests/visual/{qa,smoke}.spec.ts` | QA dimensi §3.2 via `data-qa` + getBoundingClientRect (±4px), overflow 320–1440, smoke screenshot; output `web/tests/visual/out/` (gitignored) |
| `web/tests/visual/scan.spec.ts` | Alur Scan Struk (4 spec, OCR di-stub via route): auto-simpan ≥60, konfirmasi <60, error 422, dropzone |
| `web/scripts/check-bundle-size.mjs` | Enforces 150 kB gzip initial-JS budget from `dist/.vite/manifest.json` |
| `web/eslint.config.js` | Flat config: typescript-eslint (type-checked), jsx-a11y, react-hooks, react-refresh, prettier |
| `web/.prettierrc.json` | No semicolons, single quotes, trailing commas, width 100, tailwind plugin |
| `web/components.json` | shadcn/ui metadata (new-york, neutral, CSS variables) |
| `web/tsconfig*.json` | Project references: `app`, `node`, `e2e` |

## `docs/`

| Path | Purpose |
|---|---|
| `docs/Functional_Specification_Personal_Expense_Tracker_v5_SpringBoot.md` | **Authoritative product spec v5** (337 lines): architecture, data model, endpoint table, business rules §10, tech stack §9, milestones §11, decisions §12 |
| `docs/openapi.json` | Generated OpenAPI 3.1 contract (committed; CI enforces no drift) |
| `docs/ui-ux-finance-mobile-first.md` | **NORMATIVE visual spec v3** (367 lines, since 2026-10-24, D32): §3 tokens, §3.2 dimensions, §6 tiga layar, §9 chart/tick, §14 urutan kerja, §15 checklist. Menggantikan `docs/SKILL-UI-UX.md` (dihapus) dan tema teal. `docs/reference/*.png` tetap **absen** — QA dari angka dokumen (§13.1) |

## `infra/`

| Path | Purpose |
|---|---|
| `infra/docker-compose.yml` | Services `db`, `api`, `caddy`, `backup`; network `private`; volumes `pgdata`, `caddydata`, `caddyconfig` |
| `infra/docker/api.Dockerfile` | Multi-stage: `maven:3.9-eclipse-temurin-21` → `eclipse-temurin:21-jre-jammy`; non-root user `pet` (uid 1001); `SPRING_PROFILES_ACTIVE=prod`; healthcheck on `/actuator/health` |
| `infra/docker/backup.Dockerfile` | `alpine:3.21` + `postgresql17-client` + `rclone` + `age` 1.2.1; runs `backup-loop.sh` |
| `infra/caddy/Caddyfile` | TLS/ACME, zstd+gzip, `/api/*` and `/actuator/*` proxies, immutable asset cache, SPA fallback |
| `infra/scripts/backup.sh` | `pg_dump` → `age --encrypt` → optional `rclone copy` → retention prune |
| `infra/scripts/backup-loop.sh` | Loops `backup.sh` every `BACKUP_INTERVAL_SECONDS` (default 86400) |
| `infra/scripts/restore.sh` | Decrypt + `pg_restore`; refuses restore to the live DB unless `ALLOW_DESTRUCTIVE_RESTORE=1`; requires `RESTORE_DB` |
| `infra/.env.example` | Template for `infra/.env` (DB, DOMAIN, ACME, security flags, backup) |
| `infra/.env`, `infra/backups/` | **Local, gitignored, contains secrets** — never read into memory or commit |

## `.github/`

| Path | Purpose |
|---|---|
| `.github/workflows/ci.yml` | Jobs: `api` (`cd api && mvn -B -ntp verify` + OpenAPI drift), `web` (typecheck/lint/test/build:check), `contract` (Orval drift), `e2e` (postgres service + API + CLI user + Playwright), `image` (Docker build, needs `api`+`web`) |
