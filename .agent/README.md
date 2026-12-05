# Agent Memory Index — personal-expense

## Purpose

This is the index and workflow for the persistent project knowledge base. OpenCode loads this file as an instruction through the root `opencode.json`. The root `AGENTS.md` defines the repository-wide task workflow. At the start of each task, load the memory notes relevant to the request and verify important facts against current source code.

> **Branch `java-to-rust` (2026-12-05):** Java API dihapus; hanya `rust/api/` yang tersisa. Catatan di bawah yang menyebut Maven/Jar/Spring berlaku untuk branch `main`. Deploy SnapDeploy API: Root Directory `.`, Dockerfile `rust/api/Dockerfile`, Start Command kosong. Lihat `.agent/deployment.md` §SnapDeploy API container (Rust).

## Initial status

- **Onboarding status:** **Completed with limitations** — the full source-code analysis was
  performed on 2026-10-21, re-checked in a consistency audit on the same day, the API suite plus
  Docker daemon were verified on 2026-10-23, **milestones M1–M4 were implemented, validated and
  committed 2026-10-23/24** (M2 `527ac35`+`d1aa318`, M3 `1900d9e`+`08148cf`, M4 `7718a6d`+
  `91c3a83`), and **M5 (backup.json + merge import, login rate limit, offline outbox, restore
  drill) was implemented and validated on 2026-10-24** (API **102/102**, web 25/25 + 128.7 kB,
  Compose restore drill passed — see the "M5 implementation pass" in `task-history.md`), and the
  **full visual re-skin per `docs/ui-ux-finance-mobile-first.md`** (teal → blue §3, Dashboard/
  AI Insights/Goals §6 + primitives + chart + visual QA 6/6) was implemented and validated the
   same day (web **43/43** + 130.8 kB; see "Visual re-skin" in `task-history.md`), and **committed
   2026-10-24** (`6208d51` + `6737fdd` + this docs commit). Later follow-ups — Transaksi
   wheel-picker + uniform desktop width, live-stack recovery (stale api image + YAML `//`
   pitfall), and the **Scan Struk feature** (API `receipt/` + Tesseract in the api image + web
   `/scan`; API **125/125**, web **46/46**, playwright **13/13**, live OCR drill verified
   end-to-end) — were validated and **committed + pushed 2026-10-25** (`beb773d` api,
   `7b66867` web, `9c87f5e` docs(agent)). On **2026-10-26**: all Spring beans were refactored to
   Lombok `@RequiredArgsConstructor` (`8c6da4f`+`75f1ccc`), the user's fail-fast config
   (defaultless `application.yml` + `spring-dotenv` reading `api/.env`) was validated and committed
   (`2bd1913`, decision D36), and a **foreign-project DB incident** (another app had renamed our
   `users`→`users_` via the published 5433 port) was recovered non-destructively — see
    `known-issues.md` issue 3. API **125/125**, live stack re-verified healthy. Same day: the
    **password-recovery feature** (decision D37 — CLI `issue-reset-code`, `POST /auth/reset-password`,
    web `/reset-password` + "Lupa password?") was implemented and validated (API **134/134**, web
    46/46 + 131.3 kB, live drill incl. session-kill; committed `7a72acd`+`5eec754`), the Docker-Desktop
    IPv6 `localhost` hang was diagnosed and fixed by `docker desktop restart`
    (`known-issues.md` environment notes), and the owner password was rotated via CLI. Same day the
    **observability batch from `next-action.md`** (decision D38 — JSON logs prod, `X-Request-Id`
    correlation, MDC user context, service slow-op aspect, native-query/transaction audit tests)
    was implemented and validated: API **158/158**, live prod-JSON drill passed (committed
    `7a72acd`+`5eec754` — lalu batch UI liquid tab bar/pengaturan/motion menyusul di `5eec754`).
    Masih hari yang sama: **perbaikan parser struk** — koreksi silang aritmatika subtotal+fee+payment
    vs grand total (kasus nyata misread OCR 69.900→69.300), API **164/164**, belum di-commit (item 22).
    Lanjutan 2026-10-27 (masih item 22): akurasi end-to-end pada foto asli user — preprocessing
    grayscale Java-murni, Tesseract 4.1.1→5.3.4 (base noble), toleransi label OCR, flag debug
    `ocrText`; drill live → 69300/conf 100, API **166/166**. Koreksi hari itu juga (kasus BEEPOS
    51.000 vs 191.475): mask-latar preprocessor merusak angka di bawah bayangan → preprocessor
    disederhanakan + service best-of dua pass; API **167/167**, drill live BEEPOS → 191475.
    Masih 27-10: tanggal add/edit transaksi kini pakai wheel picker (`DateWheelSheet`, item 23) dan
    kasus "localhost refused" di HP = akses LAN (setup `DOMAIN`+cookie di `deployment.md`, bukan bug app).
    Hari itu juga bug logout (UI membeku "authenticated" karena `queryClient.clear()` membekukan
    observer) diperbaiki + tes e2e logout/relogin (item 24); e2e 4/4, visual 20/20.
    Masih hari itu juga: **revisi UI 3 halaman per mockup `sample/UI/`** (login, transaksi, AI
    Insights — item 25); unit 46/46, visual 20/20, e2e 4/4 live, build 133.6 kB.
    Every meaningful area of the repository has been read. No meaningful local gap remains (the
    Playwright e2e ran 3/3 against the live Compose stack on 2026-10-24).
- **Verified root-level observations:** The root contains `api/` (Maven/Spring Boot, **not** a pnpm
  workspace package), `docs/`, `infra/`, `web/` (the only pnpm workspace package, `@pet/web`),
  `.github/workflows/ci.yml`, `.agent/`, `.editorconfig`, `.gitattributes`, `.gitignore`,
  `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `opencode.json`, `AGENTS.md`, `SETUP.md`,
  `FIRST-RUN-ONBOARDING-PROMPT.md`, `START-NEW-CHAT-PROMPT.md`.
- **Verified from source:** languages (Java 21, TypeScript ~6.0, SQL), frameworks (Spring Boot
  3.5.16, React 19 + Vite 8 + Tailwind v4), persistence (PostgreSQL 17 + Flyway + JPA), auth
  (Spring Security session + CSRF + Argon2id), the implemented endpoint set, the OpenAPI →
  Orval contract pipeline, tests, configuration, and the Docker Compose deployment.
- **Rule:** Do not treat folder names as proof of technology or behavior. Verify against source
  before relying on a memory claim.

## Memory documents

Create or maintain documents only when useful and supported by repository evidence. Do not create empty files just to match this list.

| Document | Purpose |
|---|---|
| `project-overview.md` | Project purpose, users, features, major workflows. |
| `architecture.md` | Architecture, module boundaries, dependencies, data flows. |
| `project-structure.md` | Important directories/files and responsibilities. |
| `tech-stack.md` | Verified languages, frameworks, versions, build tools, dependencies. |
| `coding-conventions.md` | Observed naming, formatting, validation, error handling, implementation patterns. |
| `business-logic.md` | Verified business rules, workflows, state transitions, edge cases. |
| `data-model.md` | Verified schema, entities, relations, migrations, persistence conventions. |
| `api-reference.md` | Verified endpoints, payloads, validation, auth, and error behavior. |
| `integrations.md` | External services and integration flows. |
| `configuration.md` | Config files, environment-variable names, profiles; never secret values. |
| `testing.md` | Test layout, validation commands, conventions, known gaps. |
| `deployment.md` | Verified build, containers, infrastructure, and deployment procedures. |
| `known-issues.md` | Confirmed bugs, reproducible issues, limitations, workarounds. |
| `decisions.md` | Meaningful technical decisions, rationale, trade-offs, status. |
| `task-history.md` | Concise record of meaningful changes and actual validation results. |
| `module-notes/` | Focused notes for complex modules when the main docs are insufficient. |

All of the documents above now exist and were written from source during the first onboarding pass.
`module-notes/` is intentionally empty — no module needed more detail than the main documents.

## Coverage after the first onboarding pass (2026-10-21)

**Inspected**
- Root: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `web/pnpm-lock.yaml` (deleted on
  2026-10-23), `.gitignore`, `.editorconfig`, `.gitattributes`, `opencode.json`, `AGENTS.md`,
  `SETUP.md`, both prompt files, `git log` / `git status` / `git check-ignore`.
- `api/`: `pom.xml`, Maven wrapper properties, all **34** Java sources under
  `src/main/java/com/fastwork/expense/{auth,user,common,config,ops,cli,budget}`, the **6** YAML
  configs under `src/main/resources`, both Flyway migrations, and all **4** test classes.
- `web/`: `package.json`, `vite.config.ts`, `orval.config.ts`, `eslint.config.js`,
  `.prettierrc.json`, `components.json`, `playwright.config.ts`, all `tsconfig*.json`,
  `scripts/check-bundle-size.mjs`, `index.html`, every file under `src/` (including
  `src/api/generated/`), `e2e/auth.spec.ts`, and the resolved versions in `pnpm-lock.yaml`.
- `docs/`: functional spec v5, `openapi.json`, `SKILL-UI-UX.md`.
- `infra/`: `docker-compose.yml`, both Dockerfiles, `Caddyfile`, all three shell scripts,
  `.env.example`.
- `.github/workflows/ci.yml`.

**Deliberately not opened:** `infra/.env`, `infra/backups/backup.key`,
`infra/backups/*.dump.age` (secrets), `node_modules/`, `web/dist/`, `api/target/` build output
(except the stale Surefire report headers, read only as historical evidence).

**Validation actually performed** (web only — see `testing.md` for the full table)
`pnpm --filter @pet/web test` (9 tests passed), `typecheck`, `lint`, `build:check`
(initial JS 122.6 kB gzip vs the 150 kB budget), and `api:generate` (regenerated client identical
to the committed one — no contract drift). A second pass re-ran the same three fast commands after
the audit edits.

**Remaining gaps / to verify later**
- The Compose stack was exercised from this project on 2026-10-24 twice: the M5 restore drill
  (`docker compose exec` backup → fresh dump + restore into `restore_drill` + guard refusal) and
  the **Playwright e2e run, 3/3 passed** against `http://localhost` with a disposable CLI user
  (see `testing.md`). No meaningful local gap remains.
- ~~No feature code exists yet for categories, transactions…~~ **M1 is implemented and committed**
  (commits `b5fbe6d`/`4ffda80`/`12e5a05`). **M2** (budgets + today) is committed
  (`527ac35`/`d1aa318`), **M3** (summary) is committed (`1900d9e`/`08148cf`), **M4**
  (closing/Excel/reopen) is committed (`7718a6d`/`91c3a83`), and **M5** (backup.json + import,
  rate limit, offline outbox, restore drill) passed all validation on 2026-10-24
  (API **102/102**, web 25/25, build:check 128.7 kB; committed after the memory update — see
  `task-history.md`).
- Initial commit `e824a18` exists on `main`; `origin` is configured and **pushed successfully
  2026-10-24** (`9bbb1e3..97de6ff`) — the former 403 credential blocker is resolved.

## M1 implementation pass (2026-10-23/24)

Milestone M1 was implemented end-to-end and validated; details and the full validation table are in
`task-history.md`.

- **API** (`api/src/main/java/com/fastwork/expense/`): new feature packages `category/` (entity,
  repository, service, controller, DTOs) and `transaction/` (entity, repository, service with
  `JdbcClient` native SQL for keyset list/totals/`ON CONFLICT` upsert, controller, DTOs). New
  `CategoryFlowTest` (10) and `TransactionFlowTest` (14) integration tests;
  `PostgresIntegrationTest` reworked to a start-once-per-JVM container. `mvn clean verify` passed
  **41/41** tests and regenerated `docs/openapi.json`.
- **Web** (`web/src/`): new `lib/uuid-v7.ts` (client UUIDv7), new feature files
  `categories/categories-page.tsx`, `transactions/transaction-form.tsx`,
  `transactions/transactions-page.tsx`, new `/kategori` route, `app-shell.tsx` FAB →
  `/transaksi?add=1` with a "Kategori" nav item, `strings.ts` grew `categories`, `transactions` and
  `quickAdd` sections, and `api:generate` regenerated the Orval client. `typecheck`, `lint`,
  `test` (9/9) and `build:check` (123.4 kB gzip, budget 150) all passed.
- **Bugs fixed along the way:** swapped `findByIdAndUserId` argument order (404s), a `totals()` SQL
  text block producing `wheret.…` (500), and Testcontainers `withReuse(true)` flakiness — all in
  `known-issues.md` under "Resolved during the M1 implementation pass".
- **Committed:** **not yet** — the user deferred the commit ("nanti aja commitnya"). The work is
  uncommitted in the working tree.

## M1 commit + M2 implementation pass (2026-10-24)

The M1 tree was committed (`b5fbe6d` feat, `4ffda80` docs, `12e5a05` docs(agent)), then milestone M2
(budgeting + the "Hari Ini" page) was implemented end-to-end and validated; the full validation
table is in `task-history.md`.

- **API** (`api/src/main/java/com/fastwork/expense/`): new feature packages `budget/` (entity,
  repository, idempotent-upsert service, controller, DTOs) and `today/` (service with `JdbcClient`
  native SQL for `spentToday` + per-category daily budgets, controller, DTOs, `TodayStatus` enum
  with the AMAN/WASPADA/MELEBIHI thresholds). New `BudgetFlowTest` (9), `TodayFlowTest` (9) and
  `TodayStatusTest` (3). `mvn clean verify` passed **62/62** tests and regenerated
  `docs/openapi.json`.
- **Web** (`web/src/`): real `today/today-page.tsx` (daily-limit card with progress + status chip,
  daily-budget rows, today's transactions with edit/delete/undo, `DailyLimitDialog` → `PATCH /me`),
  new `budgets/budget-dialog.tsx` (create/update/delete budget with re-PUT undo), budget chips on
  expense rows in `categories-page.tsx`, `TransactionForm` gained an optional `onSaved`, `strings.ts`
  `today`/`budgets` sections rewritten, and `api:generate` regenerated the Orval client.
  **Ordinal shift:** the category DELETE renamed `delete1` → `delete2` (budgets took `delete1`,
  `list2`, `upsert1`) — aliases re-checked.
- **Test calibration fixes** (test code only): `List.<Map<String, Object>>of` for typed `Map.of`
  lists, a space-free test email, and inserting a `closings` parent row before setting
  `closing_id` — see `known-issues.md`.
- **Validation:** API 62/62; web `typecheck`, `lint`, `test` (9/9), `build:check` (124.0 kB gzip,
  budget 150) — all passed.
- **Committed:** 2026-10-24 — `527ac35 feat(m2): budgets + today page` + `d1aa318 docs(agent): reflect milestone M2 in memory`.

## M3 implementation pass (2026-10-24)

Milestone M3 (summary & dashboard, server-side SQL aggregation) was implemented end-to-end and
validated; details and the validation table are in `task-history.md`.

- **API** (`api/src/main/java/com/fastwork/expense/summary/`): new package with
  `SummaryController` (GET `/summary` and GET `/summary/table`), `SummaryService` (`JdbcClient`
  native SQL: KPI, shares with largest-remainder that sum to 100, budget-vs-actual with DAILY
  budgets scaled by days-in-range, zero-filled daily trend, grouped table with exact subtotals and
  a capped detail `limit` + `truncated` flag), nine DTO records, and `SummaryFlowTest` (15).
  `mvn clean verify` passed **77/77** tests and regenerated `docs/openapi.json`.
- **Web** (`web/src/`): new `lib/dates.ts` (+ `dates.test.ts`, Intl timezone math, ISO-week Monday
  start), new `features/summary/charts.tsx` + `palette.ts` (hand-rolled SVG Donut/TrendChart —
  decision D25, no chart library), full rewrite of `features/summary/summary-page.tsx` (period
  segmented control, KPI cards, two share donuts, budget-vs-actual bars, trend, grouped table with
  grand totals), `strings.ts` `summary` section rewritten, Orval client regenerated
  (`summary`/`table` — no existing names shifted).
- **Validation:** API 77/77; web `typecheck`, `lint`, `test` (14/14), `build:check` (124.5 kB
  gzip, budget 150) — all passed.
- **Committed:** same day (see `git log`); push still blocked by the 403 credential issue
  (queue item 3).

## Consistency audit (2026-10-21)

A second pass re-checked every memory claim against the current source and configuration. See
`task-history.md` for the full findings table. Corrections applied: react-router version
(8.4.0, not v7), invalid `mvn -pl api verify` command references, Java source count, explicit
dependency versions, and the newly confirmed CI `api` job defect. A character-encoding defect
introduced in the first pass (mojibake in six memory files) was detected and repaired.

## Follow-up fixes (2026-10-23)

A short maintenance task fixed the three recorded defects plus two issues discovered during the work.
Code changed (not just memory):

| Item | Change |
|---|---|
| CI `api` job | `.github/workflows/ci.yml` now runs `cd api && mvn -B -ntp verify`; hint fixed |
| Duplicate logout | `web/src/features/settings/settings-page.tsx` calls only `useAuth().logout` |
| Stale lockfile | `web/pnpm-lock.yaml` deleted; added to `.gitignore` |
| Root scripts | `package.json` filters `@pet-web` → `@pet/web` (5 scripts) |
| `.gitignore` hardening | `.env.*` + `.env.example` exceptions; `infra/backups/*` keeps `.gitkeep`; `*.log` |

Validation performed: `typecheck`, `lint`, `test` (9/9), `build:check` (122.6 kB gzip) and
`pnpm install --frozen-lockfile` — all passed. `mvn verify` and Docker-backed tests remain unrun;
see `testing.md` and `known-issues.md`. Details in `task-history.md`.

## Pending tasks (queue)

Ordered; re-verify against source before acting on any item.

1. ~~**Commit the M1 work**~~ — **Done** (2026-10-24): `b5fbe6d`, `4ffda80`, `12e5a05`.
2. ~~Commit the M2 work~~ — **Done** (2026-10-24): `527ac35 feat(m2): budgets + today page` +
   `d1aa318 docs(agent): reflect milestone M2 in memory`.
3. ~~**Push the repository**~~ — **Done** (2026-10-24): `git push origin main` succeeded
   (`9bbb1e3..97de6ff`); the 403 `yand06` credential blocker is gone (see `known-issues.md` 2).
4. ~~**Run the API suite once**~~ — **Done** (2026-10-23). `mvn -B -ntp verify` inside `api/` passed;
   re-run with the M2 suite on 2026-10-24: **62/62** tests.
5. ~~**Verify the Docker daemon**~~ — **Done** (2026-10-23). Docker Desktop was started and
   `docker info` succeeded; Testcontainers-based API tests ran and passed.
6. ~~**Resolve `docs/SKILL-UI-UX.md`**~~ — **Done** (2026-10-23). Marked the file as non-normative
   with a prominent notice at the top.
7. ~~**Start milestone M1**~~ — **Done** (2026-10-23/24); see "M1 implementation pass" above.
8. ~~**Start milestone M2**~~ — **Done** (2026-10-24); see "M1 commit + M2 implementation pass"
   above.
9. ~~**Start milestone M3**~~ — **Done** (2026-10-24); see "M3 implementation pass" above.
10. ~~**Start milestone M4**~~ — **Done** (2026-10-24); see "M4 implementation pass" above.
11. ~~**Start milestone M5**~~ — **Done** (2026-10-24); see the "M5 implementation pass" in
    `task-history.md` (backup.json + import, rate limit, outbox, restore drill; API 102/102).
    **Spec §11 is now fully implemented.** Same-day follow-up: the **Playwright e2e passed 3/3**
    against the running Compose stack with a disposable CLI user (see `testing.md`), so the only
    open remaining work is below.
12. ~~**Push the repository**~~ — **Done** (2026-10-24, see item 3). `multi-instance Redis for the
    limiter` stays a hypothetical scaling note (D30), not an active task.
13. ~~**Commit the re-skin work**~~ — **Done** (2026-10-24): `6208d51` (ops/db-port),
    `6737fdd` (web re-skin + error-state + docs normatif), `docs(agent)` (this). Lighthouse mobile
    (checklist item terakhir §15) has not been run; `docs/reference/*.png` absent so §13.2
    side-by-side was skipped — screenshots ready in `web/tests/visual/out/` (gitignored) for the
    user's visual comparison.
14. ~~**Commit the follow-up batch**~~ — **Done** (2026-10-25): `beb773d feat(api): scan struk`,
    `7b66867 feat(web): scan struk + wheel-picker + lebar seragam`, `9c87f5e docs(agent)`;
    pushed `79078a5..9c87f5e`. The former `DB_PASSWORD` secret default in
    `api/src/main/resources/application.yml` was **resolved** before the commit; the following day
    the whole file moved to **defaultless** placeholders (D36, `2bd1913`). The api image in the
    local stack was rebuilt with tesseract and the live OCR drill passed; `web/dist` is current
    (served by Caddy).
15. ~~**Commit + push the DI/config/DB-recovery batch**~~ — **Done** (2026-10-26): `8c6da4f`
     (DI Lombok), `75f1ccc` (spotless normalize), `2bd1913` (fail-fast config + spring-dotenv),
     `df7b976` (docs agent); `origin/main` = `df7b976` (pushed), live stack re-verified healthy.
 16. ~~**Commit the password-recovery batch**~~ — **Done** (2026-10-26): `7a72acd` (api) +
     `5eec754` (web). V3 + `/auth/reset-password` + CLI `issue-reset-code` + rate-limiter per-aksi;
     web `/reset-password` + link "Lupa password?".
 17. ~~**Commit the observability batch**~~ — **Done** (2026-10-26): `7a72acd` (api).
     `next-action.md` (D38) — logback JSON prod, `observability/`, 24 tes baru (API **158/158**),
     live drill JSON lolos. Termasuk update UI header-nama + editor "Nama tampilan" → `5eec754`.
 18. ~~**Commit the liquid tab bar batch**~~ — **Done** (2026-10-26): `5eec754` (web).
     `tab-navigation-revisi.md` (D39) — `liquid-tab-bar.tsx` + retract + warna biru bawaan +
     sensasi smooth; framer-motion dipasang-lalu-dihapus (tembus budget).
 19. ~~**Commit the settings-mobile fixes**~~ — **Done** (2026-10-26): `5eec754` (web).
     Tutup periode pakai `DateRangeSheet`, tombol outbox sejajar, 2 tes visual baru.
 20. ~~**Commit the bead-retract fix**~~ — **Done** (2026-10-26): `5eec754` (web) + guard
     `hasPreviewRange` ClosingSection.
 21. ~~**Commit the motion-system batch**~~ — **Done** (2026-10-26): `5eec754` (web).
     `animation-smooth.md` — token `--motion-*`, entrance dialog/toast, frame pacing terukur.
     Tervalidasi sebelum commit: API 158/158; web 46/46 unit + 20/20 visual + build 133.4 kB.
22. ~~**Commit the receipt-parser fix**~~ — **Done** (2026-10-28, `3800584` api + `59d1913` web +
     `b9fb8c1` docs, pushed): koreksi silang
     aritmatika total struk + (27-10) akurasi end-to-end: `ReceiptImagePreprocessor` (grayscale +
     stretch; Sauvola & mask-latar dibuang — mask menghancurkan angka di bawah bayangan, kasus
     BEEPOS), service **best-of dua pass** (asli vs preprocessed), Tesseract 4.1.1→5.3.4 (base
     noble), label tolerance `PBI`/`Aris`/`Oris`, properti `app.receipt.psm` + flag debug
     `ocrText`. API **167/167** (+9 tes, termasuk teks OCR foto asli CALF & BEEPOS), web 46/46 +
     build 133.4 kB, drill live: CALF → 69300/conf100, BEEPOS → 191475/conf85.
23. ~~**Commit the form date wheel sheet**~~ — **Done** (`59d1913`, 2026-10-28): tanggal
     add/edit transaksi memakai bottom-sheet wheel picker (komponen baru `DateWheelSheet`,
     trigger pill gaya Transaksi; tombol Hari ini/Kemarin tetap). Tervalidasi: web 46/46 unit +
     20/20 visual + build 133.4 kB + E2E sekali-pakai + screenshot diinspeksi.
24. ~~**Commit the logout fix**~~ — **Done** (`59d1913`, 2026-10-28): `logout()` tidak lagi
     `queryClient.clear()` (membekukan observer → UI nyangkut "authenticated" hantu) tapi
     `resetQueries()` + status 401-anonymous; +tes e2e logout/relogin, urutan tes password-salah
     dipindah (delay limiter). E2e 4/4, visual 20/20, unit 46/46, build 133.5 kB.
25. ~~**Commit the UI-revision batch**~~ — **Done** (`59d1913`, 2026-10-28): 3 halaman sesuai
     mockup `sample/UI/` — login (hero melengkung + field berikon + toggle mata + glow; TANPA link
     daftar karena tak ada signup), transaksi (HeroHeader + search overlap + kartu "Ringkasan
     Filter"), AI Insights (hero + kartu featured overlap + dekor chart + pill suggestion);
     komponen baru `hero-header.tsx`; `qa.spec` y-card 96→188; e2e label `{ exact: true }`.
     Susulan 28-10: background Transaksi diganti `sky-gradient` + `HeroClouds` ala Goals
     (`hero-edge-gradient` dihapus) — lihat `task-history.md`.
     Tervalidasi: unit 46/46, visual 20/20, e2e 4/4 live, build 133.6 kB.
26. ~~**Commit the backend-coverage batch**~~ — **Done** (`3800584`, 2026-10-28): JaCoCo
     (`api/pom.xml`, gate 0.996/0.979) + `api/lombok.config` + suite API **167 → 402 tes**
     (LINE 80,1% → 99,63%, BRANCH 66,0% → 97,99%; sisa 10 baris/21 branch terdokumentasi
     tak terjangkau). Perubahan produksi perilaku-identik: seam `CliCommandRunner`, ternary →
     if-throw      `ImportService`. Temuan: akun disabled → pesan generik (LockedException lebih
     dulu; cabang "Akun dinonaktifkan" mati di HTTP — keputusan produk belum diputuskan, lihat
     `task-history.md` "Backend coverage pass").
27. ~~**Commit the spoke-loader batch**~~ — **Done** (`59d1913`, 2026-10-28): efek loading ala
     `sample/loading/loading81.gif` direproduksi CSS murni (bukan file gif) — `.spoke-loader` +
     `@keyframes spoke-fade` di `index.css`, komponen baru `SpokeLoader` dipakai
     `FullScreenLoader`/`InlineLoader` (`loader.tsx`). Tervalidasi: typecheck/lint bersih, unit
     46/46, build 133.6 kB, screenshot + `getAnimations()` memastikan animasi jalan.
28. ~~**Commit the theme-mode batch**~~ — **Done** (`59d1913`, 2026-10-28): mode
     dark/light/system (token `.dark` di `index.css`, store `lib/theme.ts` + localStorage
     `pet.theme`, anti-FOUC `public/theme-init.js` karena CSP `script-src 'self'`, kartu
     "Tampilan" di settings) dengan animasi riak air View Transitions API (`.theme-anim` +
     `@keyframes theme-water` clip circle dari titik klik). Tervalidasi: typecheck/lint bersih,
     unit 46/46, visual 20/20, build 133.7 kB, drill headless (riak tertangkap screenshot,
     anti-FOUC di DOMContentLoaded). Jebakan `*/` dalam komentar CSS terdokumentasi di
     `task-history.md`.
29. ~~**Re-sync IP LAN akses HP**~~ — **Done** (2026-10-28, config-only): IP PC `192.168.1.6` →
     `192.168.1.19` (DHCP); `DOMAIN` di `infra/.env` disinkronkan + caddy recreate; terverifikasi
     via `http://192.168.1.19` (SPA + health + cookie CSRF). Gejala host lama: 200 body KOSONG.
     `deployment.md` diperbarui; saran DHCP reservation.
30. ~~**Commit the SnapDeploy web Dockerfile**~~ — **Done** (`eab2c3c` + `d110c22` + `f680e74` +
     `1258ee3`, 2026-10-30, pushed): root `Dockerfile`, `.dockerignore`,
     `infra/docker/web.nginx.conf.template`, and `api/Dockerfile` for the monorepo API container.
     Local builds passed: web SPA `/` + `/api/v1/health` 200 (including injected `PORT`), API
     `/actuator/health` 200. The web image explicitly runs nginx; do **not** set a `java -jar`
     Start Command on the web container. For the API, set Root Directory `api` and leave Start
     Command empty. The dashboard deploys themselves were not triggered from this machine.
     Uncommitted local Neon wiring (`@neon/config`, `@neon/env`, `api/.env` → Neon) is tracked
     separately; `neon deploy` still needs CLI auth. ↴ **Koreksi 30-10 (AGENTS.md pass):** kabelan
     Neon sudah ter-commit (`f97da12` "[MAIN] - REDEPLOY FRONTEND", package.json/lockfile + root
     `neon.ts`); yang masih uncommitted hanyalah batch audit-log auth API (AuthService/SecurityConfig
     + tes). `neon deploy` tetap menunggu CLI auth.
 31. ~~**Commit batch fitur passkey**~~ — **Done** (user-side, 2026-11-…): `9c625d2` "[MAIN] -
     ADD NEW FEATURE LOGIN WITH PASSKEY" menyusul `d6497ab`/`8875ded` (edit yml + Dockerfile).
     Catatan: pesan commit non-konvensi dari user; regresi yml `d6497ab` (default
     `WEBAUTHN_ENABLED` diubah `false`→`true`) diperbaiki batch berikutnya (item 32).
     Opsional masih terbuka: spec v5 masih menandai 2FA/Passkey "Ditunda" (baris 78/332).
 32. ~~**Commit batch issue system (log audit + tuning query + fix WebAuthn)**~~ — **Done**
     (2026-11-06): `1bcfeee` (log audit: util shared `common/AuditLog` + reset-password/rate
     limiter/backup/impor + 7 tes `AuditLogTest`), `ef4a4d3` (tuning: `totals()` tanpa join,
     `upsert()` RETURNING penuh, `table()` grand-total sisi Java, migrasi `V5__query_tuning.sql`
     partial-index closing + GIN trigram), `7996675` (fix regresi `WEBAUTHN_ENABLED` default
     kembali `false` — opt-in). Validasi: API **495/495**, JaCoCo gate lolos; rantai kontrak
     Orval → **nol drift** (butir 2 issue — API baru sudah lama ada di `docs/openapi.json`).
     Butir 3 (clean code/performance) selesai; butir 1 (log audit) selesai.
 33. ~~**Fitur reset password via OTP email (Brevo)**~~ – **Done** (2026-11-06, belum di-push):
     `07e0edf` feat(api) — `POST /auth/forgot-password` + OTP 8 digit via Brevo (D40; default
     mati, step-1 503 saat nonaktif), `ac859d1` feat(web) reset 2 langkah + client regenerated
     (nol renaming ordinal). Validasi: API **514/514** (JaCoCo gate lolos: LINE 0.99664, BRANCH
     0.97964) + web typecheck/lint bersih, **67/67** unit, build **135,6 kB/150 kB**. CLI
     `issue-reset-code` tetap sebagai jalur darurat (generator identik 8 digit). Temuan lingkungan:
     repo git NESTED di `api/` (deploy-mirror dengan pesan `[MAIN]`, HEAD `295b891`) — lihat
     `known-issues.md` "Nested git repository under `api/`". Rencana mitigasi latency-WARN login
     prod (Hikari fixed-pool + keepalive) DITANGGUHKAN menunggu keputusan owner.
 34. ~~**Revisi halaman login sesuai referensi `docs/revisi-tampilan-login.png`**~~ — **Done**
     (2026-11-11): `82ccd56` feat(web) + `c8ed1fb` feat(web). Mode gelap mengikuti mockup (laut
     malam + ombak, ikon kartu, judul 2 baris "Personal / Expense Tracker" dengan "Expense"
     aksen cyan, ikon pindah ke samping label, tombol gradien + glow, "Lupa password?" diapit
     garis); mode terang (langit pucat + panel putih) dan responsif (1 kolom <1024px, 2 kolom
     desktop). Token baru `--login-*` + utility `login-field`/`login-cta`; komponen baru
     `web/src/components/layout/auth-{shell,brand,field}.tsx`; `/reset-password` ikut shell yang
     sama. **`STRINGS.auth.passkey.login` diubah "Gunakan passkey"** (e2e `getByRole('button',
     { name: 'Masuk' })` substring → dua tombol "Masuk" = strict-mode error). Validasi: web
     typecheck/lint bersih, **67/67** unit, build **135,7 kB/150 kB**, suite visual **25/25**
     (5 tes baru `web/tests/visual/login.spec.ts`), e2e live **4/4** (user sekali-pakai
     `e2e-ui@example.com`; password owner tidak disentuh). Catatan lingkungan: **`pnpm` tidak bisa
     dipakai di mesin ini** (shim nvm "CommandNotFound", `corepack pnpm` hang) → pakai
     `npm --prefix web run …` + `web\node_modules\.bin\playwright.cmd`, dev server vite
     dijalankan manual. Desain/rencana: `docs/superpowers/specs|plans/2026-11-11-login-page-redesign*`.
 35. ~~**Batch hardening keamanan API (audit 2026-11-12, 8 task)**~~ — **Done** (2026-11-12):
     repo nested dibersihkan (`fa4af32`+`1234615`), rotasi sesi login/ganti-password, rate limiter
     lepas-IP + bucket global, forgot-password seragam, passkey UV/origin/challenge-TTL, session
     idle 24 jam (`2ac8209`…`5194a5a`; ledger `.superpowers/sdd/2026-11-12-api-security-hardening/`).
     Validasi: API **553/553** (JaCoCo LINE 0,99731/BRANCH 0,98094), web 67/67, `openapi.json`
     nol drift. **Koreksi fakta:** `mvn verify` TIDAK menjalankan `spotless:apply` (AGENTS.md +
     testing.md diperbaiki). Detail: `task-history.md` §Batch hardening; keputusan **D41**.
 36. **Follow-up audit keamanan (terbuka):** daftar temuan F-01…F-16 + M-1/M-3/M-6/M-8/M-11 yang
     di-defer — rujukan file:baris di `known-issues.md` §Temuan audit; termasuk **timing oracle
     reset-password** saat email aktif (kirim Brevo async — juga menutup "Brevo tanpa timeout
     menahan transaksi DB"). **Checklist manual owner:** (a) privatisasi repo nested
     `mr-awe-dev/personal-expense-api` (masih PUBLIC), (b) rotasi password DB Neon, (c) deploy
     ulang image API di SnapDeploy (kode batch ini belum tentu ter-deploy), (d) set
     `WEBAUTHN_ALLOWED_ORIGINS` tanpa wildcard subdomain di environment.

## Required task workflow

1. Read this index and the memory notes relevant to the request.
2. Inspect current source/configuration needed for the task; verify memory when important.
3. Implement only the requested, relevant changes.
4. Run appropriate validation when practical and report actual results.
5. Update affected memory after meaningful code or knowledge changes.
6. Ensure the notes reflect the final source state, include useful relative paths, and mark uncertainty clearly.
7. Update this index if the memory structure or onboarding status changes.

## Memory quality and security

- Use evidence from source, active configuration, tests, migrations, or reliable existing documentation.
- Include repository-relative paths and relevant class/function/route/configuration names.
- Label unknowns `Unverified` or `Needs Investigation`.
- Prefer updating notes over creating duplicates; remove stale claims only after verifying the replacement.
- Keep notes concise. Do not copy entire files or large diffs into memory.
- Never store passwords, tokens, API keys, private keys, credentials, or sensitive production data.
- Never claim tests, builds, or inspections succeeded unless actually performed.
- Current source code and verified behavior take precedence over stale memory.

## Onboarding status tracking

After initial analysis, replace the `Pending source-code inspection` status with an accurate status, list the areas reviewed, and record important unreviewed areas or blockers. Use `Complete` only when all meaningful areas of the repository have actually been reviewed; otherwise use `In progress` and state what remains.

**Current status: `Complete`.** All meaningful areas of the repository have been read from source,
including the M1–M5 feature code (M5 finished 2026-10-24). Earlier environment limits (API suite,
Docker) were cleared on 2026-10-23; the M5 restore drill exercised the Compose backup pipeline and
the Playwright e2e suite ran 3/3 against the live Compose stack on 2026-10-24. The former git push
credential blocker (403 `yand06`) was resolved the same day — `origin/main` is up to date.
