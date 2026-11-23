# Known Issues & Limitations — personal-expense

Verified against the source during onboarding and the consistency audit (both 2026-10-21), the
2026-10-23 follow-up fixes, the M1 implementation pass (2026-10-23/24) and the M2 pass
(2026-10-24).

## Open issues

### 2. ~~Push blocked: pusher `yand06` has no permission on `mr-awe-dev/personal-expense`~~ — **Resolved 2026-10-24**

The credential issue is gone: `git push origin main` succeeded (`9bbb1e3..97de6ff`), so the local
credential store now authenticates as an account with push access. `origin/main` tracks `main`.

### 3. ~~Foreign tables overwrote `users` in the local `expense` DB~~ — **Resolved 2026-10-26**

While rebuilding the api image after the DI refactor, the container failed Hibernate
`ddl-auto=validate` with `users.id` found as `int8` instead of `uuid`. Root cause: a **different
project** (`personal-finance-app-backend`, whose images were present in Docker) had pointed at the
same `expense` database — most plausibly through the host-only `127.0.0.1:5433` port published in
`6208d51` for GUI tools — and ran its own migrations: it **renamed our `users` → `users_`** and
created its own `users` (`bigint`, `saldo`, `parent`, `level`) plus a `transaksi` table. **Our data
was intact** (1 owner row; all FKs followed to `users_`; Flyway history untouched; the other
project's containers had been stopped for 7 days).
_Fix (non-destructive, one transaction):_ `pg_dump -t public.users -t public.transaksi` →
`infra/backups/foreign-personal-finance-20261026.sql` (gitignored, restorable into that project's
own DB) → `DROP TABLE transaksi; DROP TABLE users; ALTER TABLE users_ RENAME TO users;`. Verified
`users.id=uuid`, 1 row, 8 tables = exactly our schema, all FKs → `users`; api rebuilt healthy and
every endpoint returned the correct 200/401. **Prevention:** keep the foreign project on its own
database name; the published 5433 port is the likely ingress — remove it (`infra/docker-compose.yml`
`db.ports`) if GUI access to this DB is not needed.

## Resolved on 2026-10-30

### SnapDeploy generated Dockerfile failed with `tsc: not found`

SnapDeploy auto-generated a Dockerfile that ran the root `build` script (`pnpm --filter @pet/web
build`) before `web/package.json` was copied, so `web/node_modules` was empty and `tsc` was
missing (`ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL @pet/web@0.0.1`). The generated install also excluded
dev dependencies. _Fix:_ a committed root `Dockerfile` copies all pnpm workspace manifests
(including `web/package.json`) before `pnpm install --frozen-lockfile`, builds `web/dist`, and
serves it with nginx. Local `docker build` and runtime `/`, `/transaksi`, `/favicon.svg`, and
`/api/v1/health` all returned 200 on 2026-10-30. Remember: SnapDeploy builds the **pushed** repo,
so the Dockerfile and lockfile must be committed/pushed.

### SnapDeploy asked for a Node start command when deploying the API

Cause: the container's Root Directory was the repo root, so SnapDeploy detected the pnpm
`package.json` (Node workspace) instead of the Spring Boot app. _Fix:_ set Root Directory to `api`
for the API container (the web container keeps the repo root). `api/Dockerfile` now exists so the
build uses Java 21 + Tesseract directly; leave Start Command empty. Do not select `node index.js`
or `npm start`.

### SnapDeploy web container crashed with `java: not found`

A custom Start Command `java -jar target/*.jar` was set on the **web** container. The root
Dockerfile is an nginx image for the Vite SPA: no JDK and no Maven jar. The image now declares
`CMD ["nginx", "-g", "daemon off;"]`; leave SnapDeploy's Start Command empty (or use that nginx
command). Java belongs to a **separate API container**, not the web container. The existing
`infra/docker/api.Dockerfile` is built with the repo root as context for Compose; a SnapDeploy API
container with root directory `api/` would need a dedicated `api/Dockerfile`.

## Resolved during the M2 implementation pass (2026-10-24)

Calibration fixes confined to **test code** (the shipped implementation tests passed after them):

- `Map.of(Map.of(...), ...)` inside a lambda typed `Map<String, Object>` broke type inference
  (`BudgetFlowTest` payload lists) → rewritten as `List.<Map<String, Object>>of(...)`.
- A test user's email contained a space ("Orang Lain@Example.com"); `normalizeEmail` keeps
  non-trimmed inner content and the space made login reject it — renamed to a space-free address.
- Setting `transactions.closing_id` directly violated the composite FK `(user_id, closed_at,
cycle)` — the test inserts the parent `closings` row first (via `JdbcClient`), then updates
  `closing_id`.

Implementation note: Orval regenerating with the `/budgets` path shifted the ordinal suffixes —
the categories DELETE function changed name from `delete1` to `delete2` (budgets now own
`delete1`). Caught before commit by re-checking import aliases; see `api-reference.md`.

## Resolved during the M1 implementation pass (2026-10-23)

### Testcontainers `withReuse(true)` was flaky across runs

The static `@Container` with `withReuse(true)` in `PostgresIntegrationTest` reconnected to a stale
port-reused container on a later run (observed ports 55553/53553 → "connection refused"), failing
every Spring-context test class after the first run of the session.
_Fix:_ the container now starts once per JVM in a static block (`DockerClientFactory.instance()
.isDockerAvailable() && !POSTGRES.isRunning()` guard); `@Container`/`@Testcontainers` lifecycle and
`withReuse(true)` were removed. A full `mvn clean verify` afterwards passed 41/41.

### `findByIdAndUserId` arguments were swapped

Spring Data binds derived-query parameters positionally, but `CategoryService` and
`TransactionService` called the `[id, userId]`-ordered repository methods as `(userId, id)`, so
rename/delete/ownership checks always missed and returned 404 (or 409 for the wrong user).
_Fix:_ argument order corrected in both services; covered by the M1 flow tests.

### `GET /transactions` totals SQL produced `wheret.…`

The `totals()` text block ended with `where """`, so appending the condition string produced
`wheret.closing_id …` → `BadSqlGrammarException` and a 500 for every list request.
_Fix:_ text blocks end with a plain `"""` and the `" where " + where` concatenation adds the space.

## Resolved on 2026-10-23

### Git repository had no commits (formerly issue 2)

The repository now has its initial commit: `e824a18 chore: initial commit (M0 auth, PWA shell, CI,
infra)` — 153 files, branch `main` (the branch reported as unborn `master` before the commit).
The commit excludes `infra/.env`, `infra/backups/*` secrets, `api/target`, `node_modules`, `web/dist`
and `web/test-results`; it includes `infra/.env.example` and `infra/backups/.gitkeep` by design.

### Duplicate logout request on the Settings page (formerly issue 1)

`web/src/features/settings/settings-page.tsx` used to call the generated `logout` mutation **and**
`logoutSession()` from `web/src/features/auth/auth-provider.tsx` in `onSuccess`, producing two
`POST /api/v1/auth/logout` requests per click.
_Fix:_ the page now uses `useMutation({ mutationFn: logoutSession })`; only the auth provider calls
the endpoint (once), then clears the query cache and the persisted IndexedDB cache. Errors still
reach the page's `onError`. Verified with `typecheck`, `lint`, `test` and `build:check`.

### Stale duplicate lockfile `web/pnpm-lock.yaml` (formerly issue 2)

The root `pnpm-lock.yaml` (importers `.` and `web`) is the authoritative workspace lockfile used by
`pnpm install` and CI (`cache-dependency-path: pnpm-lock.yaml`). The leftover standalone lockfile
`web/pnpm-lock.yaml` was **deleted** and `.gitignore` now lists `web/pnpm-lock.yaml`.
`pnpm install --frozen-lockfile` at the root passes after the deletion.

### CI `api` job ran Maven where there is no project (formerly issue 4)

`.github/workflows/ci.yml` now runs `cd api && mvn -B -ntp verify` (previously `mvn -B verify` from
the repository root, where no `pom.xml` exists). The error hint now says
`cd api && mvn -B verify` (previously the invalid `mvn -pl api verify`). The OpenAPI drift check
still compares `docs/openapi.json` from the repository root — the location
`api/src/test/java/com/fastwork/expense/contract/OpenApiExportTest.java` writes to. The job has
**not** been executed locally (see environment limitations).

### Root `package.json` scripts used a non-existent filter

The five root scripts used `pnpm --filter @pet-web`, but the workspace package is `@pet/web`
(confirmed: `pnpm --filter @pet-web lint` printed "No projects matched the filters"). Fixed to
`pnpm --filter @pet/web …`; `pnpm test` and `pnpm lint` from the root now run against `@pet/web`.

### `docs/SKILL-UI-UX.md` did not match this project (formerly issue 1) — **resolved 2026-10-24**

The document described a different finance app (Dashboard / AI Insights / Goals with a blue
`--primary-500: #0DB1E8` palette and custom SVG charts) and required reference images at
`docs/reference/*.png` that did not exist. It was first marked non-normative (2026-10-23), then the
user supplied the corrected normative version `docs/ui-ux-finance-mobile-first.md` (v3) and the old
file + `docs/referensi-ui.webp` were **deleted**. The teal tokens (`--primary: oklch(0.51 0.1 185)`)
were replaced by the blue §3 token set on 2026-10-24 (decision D32) — see the "Visual re-skin" entry
in `task-history.md`. `docs/reference/*.png` remains absent; QA runs from the document numbers
(§13.1).

## Environment notes (updated 2026-10-26)

- **Blank page after rebuild = dist basi/broken (2026-10-27).** A `pnpm build:check` run inside a
  pipeline (`build:check | grep … | tail`) exits 0 even when the BUILD fails (pipeline status =
  tail's), so a failed/interrupted vite build went unnoticed: Caddy served `web/dist/index.html`
  referencing hashed assets that no longer existed (`dist/assets` empty, all 404) → white screen on
  `http://localhost`, while ALL tests stayed green because the visual/e2e suites run against the
  Vite DEV server (5173), not the built bundle. Detection: `curl http://localhost/` + check every
  referenced `/assets/*` returns 200. Prevention: never pipe build output before checking exit
  status; after any rebuild, smoke the production bundle via `http://localhost` (headless browser
  or curl asset hashes). Suspected trigger: Windows bind-mount file locking while Caddy actively
  served `web/dist` during `emptyOutDir`.

- **Docker Desktop IPv6 proxy hang (2026-10-26).** Symptom: whole Compose stack healthy,
  `http://127.0.0.1/` → 200, but `http://localhost/` and `http://[::1]/` hang until timeout
  (Windows resolves `localhost` to `::1` first; `com.docker.proxy` still _listened_ on `[::1]:80`
  but stopped forwarding). `docker compose up -d --force-recreate caddy` did **not** help;
  `docker desktop restart` fixed it (all three variants 200 again; SPA verified served).
  If it recurs, restart Docker Desktop rather than rebuilding images/containers.
- **Java/Maven.** The API suite (`mvn verify`) was successfully run inside `api/` by setting
  `JAVA_HOME` to `C:\Program Files\Java\jdk-21` and prepending `C:\Program Files\Java\jdk-21\bin` and
  `C:\Program Files\Maven\apache-maven-3.9.16\bin` to `PATH`. JDK **21.0.9** and Maven **3.9.16**
  were used. The default Oracle `javapath` shim still hangs, so always set the environment variables.
- **Docker.** Docker Desktop was started and `docker info` succeeded. Testcontainers-based API tests
  ran as part of `mvn verify` (41/41 green after the M1 suite: 13 auth + 10 categories +
  14 transactions + 3 UUIDv7 + 1 OpenAPI). The Compose stack has been exercised from this project
  since: the M5 restore drill (2026-10-24) and the Playwright e2e drill (same day — see `testing.md`).
- **CLI inside a running container.** `docker compose exec api java -jar /app/app.jar
--spring.profiles.active=cli …` fails with "Port 8080 was already in use" because the CLI boots a
  second JVM in the same container as an already-running api. Use
  `docker compose run --rm api …` (fresh container on the same network) — corrected in
  `deployment.md` step 5. Spring Session column is `principal_name` (not `principal`) in this
  version — relevant when pruning a disposable test user's sessions.

## Known implementation gaps (intentional, tracked by the milestone plan)

- **M1–M5 are all implemented as of 2026-10-24** (M5: offline outbox, `backup.json` export +
  merge import, login rate limiting, restore drill — see `task-history.md`). Remaining known gaps
  (bread-and-butter, not milestone blockers): the items below.
- Category-filtered transaction list (the `categoryId` query param) is supported by the API but not
  yet exposed in the UI.
- `PATCH /me` treats a `null` field as "no change", so there is no way to remove an existing daily
  limit from the UI (setting 0 is possible but means "zero allowance", not "no limit").
- The login rate limiter is **in-memory and single-instance** (D30): a restart resets the buckets;
  horizontal scaling would need shared storage. The outbox flush likewise runs only in the browser
  tab that flushes (no cross-tab coordination beyond SharedStorage — none implemented).
- Import has **no replace mode** by design (D29) — a wrongly-imported file can only be cleaned via
  delete-data or a DB restore.
- Backup `GET /export/backup.json` streams the whole briefcase as a JSON string in memory (fine for
  the per-user volume; not a chunked streaming implementation).
- Reopen cannot restore transactions deleted by delete-data — by design (D28); the `.xlsx` of a
  reopened period is also gone (its log row was deleted).

## M2 design notes (not bugs, recorded for future passes)

- Budgets of archived categories remain listed on `GET /budgets` and in the Today card (flag
  `categoryArchived`) — matching spec FR-B-1's "budget survives archive".
- The Today card only shows `period = DAILY` budgets; monthly budgets surface in the M3
  Ringkasan budget-vs-actual block (`summary/SummaryService`) instead of the daily card.
- Budget undo after delete re-PUTs the previous payload (`upsert1`) instead of a soft-delete,
  mirroring the transaction undo pattern.

## Spec ↔ implementation divergences (informational, not bugs)

| Spec                                                     | Implementation                                                                                                                                                                                                               | Note                                                                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| §6 enum mapping via `@JdbcTypeCode(SqlTypes.NAMED_ENUM)` | custom `@JdbcType` classes + `AttributeConverter`s (`api/src/main/java/com/fastwork/expense/config/`, `common/TxTypeConverter`, `user/UserRoleConverter`, `budget/BudgetPeriodConverter`)                                    | Different but working; the custom type also fixes `citext` binding.                                            |
| §3 Orval also generates Zod schemas                      | Orval generates TS types + react-query hooks only (`web/orval.config.ts`)                                                                                                                                                    | No Zod-from-OpenAPI pipeline.                                                                                  |
| §3/§9 `JdbcClient` / native SQL aggregation              | The transaction list/upsert/totals (M1), budgets/today (M2), summary (M3) and closing (M4) use `JdbcClient` native SQL                                                                                                       | Matches the spec direction.                                                                                    |
| §6 transaction ID may be client-generated                | Implemented in M1 (`web/src/lib/uuid-v7.ts` + `TransactionService.upsert`)                                                                                                                                                   | Resolves the former divergence.                                                                                |
| §5.1 FR-QA-02 optimistic insert                          | M5: offline `NetworkError` path inserts an optimistic `pendingSync` row locally; online path stays server-confirmed + invalidation                                                                                           | Resolved in M5-C for the offline case.                                                                         |
| §5.9/§11 backup terenkripsi                              | `backup.json` is written by the **server** in the response body and encrypted/transported by the platform's own HTTPS + the gitignored `infra/backup` age pipeline (`pg_dump` → `age`), **not** by a client-side crypto step | Same practical protection level; the spec's "encrypted" wording was satisfied by the Compose age drill (M5-D). |
| §5.6/§9 summary charts (spec mentions Recharts)          | Hand-rolled SVG Donut/TrendChart (`web/src/features/summary/charts.tsx`, decision D25)                                                                                                                                       | Bundle-friendly; a11y via text lists next to each chart.                                                       |
| §11/close "streaming" Excel export                       | POI SXSSF workbook assembled into one `byte[]` (`closing/ClosingExcelWriter`)                                                                                                                                                | SXSSF keeps row memory bounded; the per-user export is small. Verified by POI-based test parsing (M4).         |

## Notes during the M4/M5 implementation passes (not bugs)

- **Orval ordinal renumbering is expected on every alphabetically-earlier endpoint addition.** After
  M4: `list`=closings, `list1`=categories, `list2`=transactions (`List2Params/Sort/Type`),
  `list3`=budgets. The M5 additions (`exportBackupJson`, `importData`) did **not** shift duplicates.
  Orval also keeps stray exports (`listParams`, `listType`, stale `list1Sort`)
  in `web/src/api/generated/` — unused, harmless; do not "fix" them manually.
- Generated DTO fields are **optional** in the TS models (`periodStart?: string`,
  `txCount?: number`), so consuming code needs `?? 0` / `as string` coercions at render sites —
  orval makes no non-optional property distinction. Precedent: `budget.categoryId as string` in
  `categories-page.tsx`.
- The preview range defaults are **render-derived** (state `typedFrom/typedTo` + fallback to
  `preview.from/to`); an effect with `setState` is rejected by the `react-hooks/set-state-in-effect`
  lint rule. Clearing either date input clears both (the preview reverts to the server default).
- **M5 API gotchas:** pgjdbc cannot bind `java.time.Instant` directly into a `timestamptz`
  parameter — wrap with `OffsetDateTime.ofInstant(instant, ZoneOffset.UTC)` (first `mvn verify`
  run caught six such failures). The `closings` table has no `created_at`; order by
  `closed_at asc, id asc` instead. Swagger's `@RequestBody` annotation must be fully qualified
  (Java has no `import ... as`), so `ExportController.import` uses
  `@io.swagger.v3.oas.annotations.parameters.RequestBody` next to Spring's `@RequestBody`.
- **Compose images can be stale relative to source (bit twice):** the local `backup` image
  pre-dated the guard-reworded `restore.sh` (2026-10-24 drill), and the `api` image pre-dated all
  of M1–M5 so every new endpoint answered `404 NOT_FOUND "Endpoint tidak ditemukan"` from the live
  stack at `http://localhost` even though the SPA was current (2026-10-25). `docker compose build
<svc>` + `up -d <svc>` fixes both. **Always rebuild after backend milestones, before any
  drill/live use.**
- **YAML has no `//` comments:** a trailing `// …` on a value line becomes **part of the value**.
  A working-tree edit `password: ${DB_PASSWORD:<real>} // not hardcoded…` made Spring send
  `<real-password> // not hardcoded…` to Postgres → `28P01 password authentication failed`, and
  the api container crash-looped on Flyway. Use `# …` for YAML comments; keep real credentials in
  `infra/.env` (compose already injects `DB_PASSWORD`), never as a yml default.
- The outbox lazily resolves a queued inline category only from the **current process** map
  (`rememberInlineCategory`); if the tab is reloaded between queueing and the flush, the entry
  still flushes (category-create is the first entry) — only `pendingSync` chip styling for the
  pending name is session-scoped.

## Documentation gaps

- No README at the repository root; `SETUP.md` covers the agent kit, not the app.
- No runbook for "first user creation" outside `infra/` and the CLI code.
- No documented local Postgres bootstrap other than `infra/docker-compose.yml`.

## Resolved on 2026-10-31

### Swagger UI blank + CSP backend malformed (`form-action` tanpa `;`)

Dua temuan terpisah dari satu laporan "Swagger UI blank" di `http://localhost/swagger-ui/`:
(1) **CSP bug nyata** di `SecurityConfig.CSP`: `form-action 'self'` tanpa `;` berujung pada
header `form-action 'self' connect-src 'self'` — directive `connect-src` tidak pernah terpasang
(ekstensi `app.security.backend-url` senyap rusak). _Fixed 2026-10-31_ (tambah `;`, tes
diperkuat). (2) **Blank-nya** sendiri bukan server: `swagger-initializer.js` gagal di browser
karena `localhost` resolve ke `[::1]` (wslrelay) yang intermittent — jalur IPv4 selalu sehat
(0/40 gagal vs 19/40 di IPv6). Untuk diagnostik curl di mesin ini gunakan
`curl -4 -H "Host: localhost" http://127.0.0.1/...`; jangan simpulkan server rusak dari
gagalnya request ke `localhost`/`[::1]`.

## Nested git repository under `api/` (discovered 2026-11-06)

- `api/.git` exists as a **separate** git repository (own `origin`, branch `main` tracking its own
  `origin/main` in sync) whose history is the user's `[MAIN]`-message deploy-snapshot chain
  (CORS → passkey → dockerfile → yml, HEAD `295b891` as of this date) — **not** the canonical repo.
- Running `git` with this folder as workdir (`api/`) silently resolves to _that_ repo: statuses and
  logs look plausible but describe the wrong history (its tree predates both the issue-system and
  OTP batches). Symptom seen once: `git log` from `api/` showed the `[MAIN]` chain while the root
  repo's HEAD was `3393b13`.
- **Always run git from the repository root** (`git -C api/...` only with an explicit `git -C ..`
  path, never bare from inside `api/`). Do not commit or push inside `api/`; do not delete
  `api/.git` without asking the user (it belongs to their deploy tooling).

### KRITIS: repo `api/` itu publik dan sudah membocorkan `.env` (ditemukan 2026-11-12)

Audit keamanan API (2026-11-12) menemukan kondisi berikut di repo nested `api/`:

- `origin` = `https://github.com/mr-awe-dev/personal-expense-api.git` — **PUBLIC**
  (`gh repo view` → `"visibility":"PUBLIC"`), berbeda dari repo induk `personal-expense` yang
  **PRIVATE**. 889 file ter-track, tanpa `.gitignore` sama sekali.
- `.env` **ter-track dan sudah ter-push** ke `origin/main` (`git ls-tree -r origin/main` memuat
  `.env`). Isinya memuat kredensial DB Neon yang nyata (`DB_HOST`, `DB_USER`, `DB_PASSWORD` —
  nilainya konkret, bukan placeholder). Nilai tidak boleh disalin ke dokumen mana pun.
- `target/` **ter-track** (679 file): termasuk `target/personal-expense-api-0.0.1-SNAPSHOT.jar`
  (±100 MB) dan `target/site/jacoco/**/*.html` yang memuat **kode sumber penuh** sebagai HTML.
- Risiko: siapa pun bisa membaca kredensial DB produksi dari GitHub dan mengunduh source code.

Tindakan yang diperlukan (owner, manual — bukan lewat agent):

1. **Rotasi password DB di Neon** — BELUM SELESAI, wajib. Nilai lama masih hidup di riwayat lama.
2. ~~Tambah `api/.gitignore` dan keluarkan `.env` + `target/` dari index repo nested~~ — SELESAI
   2026-11-12 (lihat paragraf "Remediasi 2026-11-12" di bawah).
3. **Privatisasi repo nested** — BELUM SELESAI, wajib (butuh akun owner/admin; token mesin ini
   `yand06` hanya punya `push`). Sampai itu dilakukan, riwayat lama tetap publik.
4. Terapkan `BFG`/`filter-repo` bila riwayat lama tetap tersimpan di cache/clone publik.

Catatan: `api/.env` **aman di repo induk** (root `.gitignore:12` mengabaikan `.env`; sejak
`api/.gitignore` dibuat, `git check-ignore -v api/.env` → `api/.gitignore:1`). Yang bocor hanya
repo nested.

**Remediasi 2026-11-12 (Task 1, dikerjakan agent):** `api/.gitignore` dibuat (`.env`, `target/`,
`*.log`, `!.mvn/`, `!.mvn/wrapper/`), lalu `.env` + `target/` (679 file) dikeluarkan dari index repo
nested via `git rm -r --cached` dan di-commit (`fa4af32`, sudah di-push: `47b1a80..fa4af32 main ->
main`). Tree `origin/main` kini 210 file — diverifikasi **tanpa** `.env`, `.jar`, maupun `target/`
(cek silang lewat GitHub API `git/trees/main?recursive=1`). File **tetap ada di disk** (`api/.env`,
`api/target/`) karena penghapusan hanya di index; build lokal tetap membaca `api/.env`.

**Dua hal masih tersisa dan wajib oleh owner:**

1. **Privatisasi repo belum berhasil.** `gh repo edit mr-awe-dev/personal-expense-api --visibility
   private` → HTTP 404 (setelah flag wajib `--accept-visibility-change-consequences` ditambahkan).
   Penyebab: token `yand06` (akun yang terautentikasi di mesin ini) punya izin `push` tapi **bukan
   `admin`** pada repo milik `mr-awe-dev` (`permissions.admin=false`). Repo masih **PUBLIC** →
   owner harus privatisasi manual (Settings → Danger Zone → Change visibility, atau `gh repo edit`
   dengan akun owner).
2. **Rotasi password DB di Neon tetap WAJIB.** Nilai lama masih ada di riwayat commit lama; push ini
   hanya membersihkan tree saat ini, tidak menyapu history. Bila history tetap terindeks publik,
   pertimbangkan `git filter-repo`/BFG atau hapus & buat ulang repo (keduanya butuh akses owner).

## Temuan audit keamanan 2026-11-12 yang belum ditangani (follow-up)

Batch hardening 2026-11-12 (8 task, lihat `task-history.md`) menutup Critical (kebocoran `.env`
repo nested) + 9 Important + sebagian Minor. Temuan berikut **sengaja di-defer** dan menjadi
kandidat task terpisah; rujukan file:baris diverifikasi terhadap source saat itu:

**Oracle waktu reset-password (residual enumeration, ruling Task 6a):** pengiriman email Brevo
masih **sinkron di dalam jalur request** (`auth/PasswordResetService.request`) — request ke email
yang tidak terdaftar vs terdaftar bisa dibedakan dari latensi saat fitur email aktif. Perbaikan
yang direkomendasikan (juga menutup "Brevo tanpa timeout menahan transaksi DB"): kirim email
di luar jalur request (async). Saat fitur email mati semua alamat dijawab 503 seragam (D40) dan
tanpa latensi Brevo, jadi oracle ini hanya relevan saat `EMAIL_ENABLED=true`.

| ID | Temuan | Rujukan |
|---|---|---|
| F-01 | `delete from transactions where closing_id = :closingId` dan `update … set closing_id = null where closing_id = :closingId` tanpa klausa `user_id` (dikompensasi oleh fakta `closingId` berasal dari closing milik user, tapi tanpa defense-in-depth) | `closing/ClosingService.java:77,83` |
| F-02 | Timeout OCR ada (`waitFor(timeoutSeconds)`) tapi proses Tesseract tidak di-`destroy()` pada path timeout — anak proses bisa menggantung | `receipt/TesseractTextExtractor.java:47` |
| F-03 | `ImageIO.read` (decode penuh ke raster) terjadi **sebelum** cek `MAX_PIXELS` — gambar raksasa bisa OOM saat decode | `receipt/ReceiptImagePreprocessor.java:35,56` |
| F-04 | Rentang `from`/`to` ringkasan tidak dibatasi jumlah harinya (limit baris tabel sudah ada `MAX_ROW_LIMIT`, rentang tidak) | `summary/SummaryService.java:276` |
| F-05/F-06 | Import: `MAX_BODY_BYTES` 10 MB dicek **setelah** body sudah di-buffer sebagai `String` (cek `contentLength` hanya bila header ada; fallback `body.length()*2` = body sudah terbaca) | `export/ExportController.java:39,86-87` |
| F-07/F-08 | Kegagalan parsalkan import memunculkan 500 (bukan 422) pada sebagian jalur; sebagian validasi baris terlewat sebelum upsert | `export/ImportService.java` |
| F-11 | springdoc/Swagger aktif pada profile default; hanya nonaktif saat profile `prod` benar-benar aktif — deploy tanpa `SPRING_PROFILES_ACTIVE=prod` mengekspos `/swagger-ui/` | `application-prod.yml` vs bagian `springdoc` di `application.yml` |
| F-13 | `file_name` arsip diambil apa adanya dari payload backup klien (divalidasi hanya non-blank) lalu dipakai di header respons | `export/ImportService.java:266-283` |
| F-15 | Formula injection Excel: `setCellValue` pada deskripsi/kategori tanpa sanitasi prefix `=`/`+`/`-`/`@` | `closing/ClosingExcelWriter.java:59,171` |
| F-16 | Parameter pencarian `q` (`ilike :q`) tanpa batas panjang `@Size` — query string panjang diteruskan ke SQL | `transaction/TransactionService.java:225` + `TransactionController` |
| M-1 | `LoginRateLimiter.emailStates` (ConcurrentHashMap per email) tidak pernah dibuang — key email tak terbatas (memory-growth pelan) | `auth/LoginRateLimiter.java:53` |
| M-3 | Timing/pesan akun nonaktif: cabang `DisabledException` ditangani tapi urutan exception mapper bisa membocorkan perbedaan vs password salah (audit: "akun disabled → pesan generik") | `auth/AuthService.java:71` |
| M-6 | OTP reset dicetak **plaintext ke log CLI** saat `issue-reset-code` dijalankan | `cli/CliCommandRunner.java:121` |
| M-8 | Redeem kode reset: cek-valid lalu update terpisah (bukan atomik) — race dua request bisa memakai kode yang sama | `auth/PasswordResetService.java` (metode redeem) |
| M-11 | `SESSION_COOKIE_SECURE` di compose memakai fallback `:-true` tanpa guard produksi (false diterima tanpa peringatan) | `infra/docker-compose.yml:48` |

**Catatan perubahan kebijakan batch ini (bukan temuan):** bucket rate-limit **per-IP dihapus**
(`RATE_LIMIT_IP_PER_MINUTE` → `RATE_LIMIT_GLOBAL_PER_MINUTE`, default 60/menit). Alasan: deploy
di belakang Cloudflare Pages menempatkan seluruh trafik di balik IP proxy sehingga kunci per-IP
memecah limiter (satu bucket untuk semua orang) sekaligus bisa dipalsukan lewat header; IP kini
hanya telemetri log (`server.forward-headers-strategy: none`).

## Known limitations of the redesigned login page (2026-11-11)

Ditemukan saat final review; sengaja tidak diubah di batch revisi login (di luar scope / konsisten
dengan pola repo):

- **Kontras label tombol CTA**: putih di atas gradien cyan `#16C4F8→#0EA5E9` ≈ **2,04:1**
  (butuh 4,5:1). Diwarisi dari mockup owner dan konsisten dengan tombol brand aplikasi
  (`--primary-500` putih ≈ 2,48:1) — mengubahnya hanya di halaman login membuat tidak konsisten.
  B impacting: label tombol kurang terbaca di layar sangat terang / mata lelah.
- **Tanpa bottom safe-area inset**: halaman auth memakai `pb-12` polos, sedangkan halaman lain
  memakai `padding-bottom` + `env(safe-area-inset-bottom)`. Pola pre-existing di login lama.
  Dampak: baris paling bawah bisa tertutup home indicator di HP ber-notch.
- **Teks error mode terang**: `text-destructive` (#E5484D) di panel putih ≈ 3,9:1 — kelas
  pre-existing, tidak diubah di batch ini. Dampak: pesan error kurang kontras di mode terang.

Sudah diperbaiki di batch yang sama: ikon mata menutupi teks password, ilustrasi menimpa judul
di <360px, tombol submit bergeser saat error muncul, kontras placeholder mode terang (2,56→4,76:1).
