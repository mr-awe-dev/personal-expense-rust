# Repository Agent Instructions: personal-expense

OpenCode (and any `AGENTS.md`-aware agent) rules. Persistent project knowledge lives in `.agent/`
and is loaded as an instruction via `opencode.json` (`.agent/README.md` = memory index + queue).
Memory is a guide, not a substitute for verifying the current source.

> **Branch `java-to-rust`:** only the Rust API remains. `api/` (Spring Boot/Maven) was removed on
> this branch. Sections below that mention Maven, `application.yml`, jars, or `api/Dockerfile`
> describe branch `main` and do not apply here. See Deployment for the SnapDeploy Rust settings.

## Verified layout (do not re-derive)

- `rust/api/` — Rust API (Axum + SQLx), biner `pet-api`; migrasi di `rust/api/migrations/`, aset
  Swagger UI di `rust/api/src/swagger-ui/`. Konfigurasi fail-fast dari variabel lingkungan.
  `api/` (Java) tidak ada di branch ini.
- `web/` — the **only** pnpm workspace package (`@pet/web`): React 19 + Vite + Tailwind v4 PWA.
  Root `package.json` scripts (`pnpm test|lint|typecheck|build|dev`) cover **web only**, never the API.
- `docs/` — `Functional_Specification_..._v5_SpringBoot.md` (normative spec),
  `ui-ux-finance-mobile-first.md` (normative visual spec), `openapi.json` (generated — see flow).
- `infra/` — manual Docker Compose deploy (db + `rust-api` + caddy + backup); no automated deploy in
  CI. Root `Dockerfile` (web SPA, nginx runtime) and `rust/api/Dockerfile` are the **SnapDeploy**
  variants — see Deployment below; `rust/api/Dockerfile` also serves the Compose `rust-api` build.
- `sample/` — UI mockups driving current page redesigns (untracked).
- Root `neon.ts` + gitignored `.neon/` + `@neon/config`/`@neon/env` deps come from `neon init`
  (2026-10-30, CLI auth pending) — they are **not** app runtime wiring; the Rust API connects via
  `DB_*` environment variables (Compose/SnapDeploy) or `rust/api/.env` for local runs.
- `.agent/` — memory: `testing.md` (validation tables + commands), `known-issues.md` (environment
  gotchas), `configuration.md` (env var names only), `deployment.md`, `coding-conventions.md`,
  `decisions.md`, `task-history.md`.

## Commands

- API verify (Rust): `cd rust/api && cargo fmt --check`, then `cargo clippy --all-targets -- -D warnings`,
  then `cargo test -q`. CI supplies a Postgres service; local runs need the `DB_*` env (or
  `rust/api/.env`) plus `SESSION_COOKIE_SECURE=false` and `HSTS_ENABLED=false`.
- Web verify: `pnpm --filter @pet/web typecheck` → `lint` → `test` (Vitest) → `build:check`
  (bundle budget 150 kB initial-JS gzip; CI order is exactly this).
- Contract flow after any endpoint change (CI fails on drift):
  `pnpm --filter @pet/web api:generate` (Orval reads `docs/openapi.json`, which the Rust API also
  serves) → commit the resulting `web/src/api/generated` diff as-is; never hand-edit generated files.
- E2E: `pnpm --filter @pet/web e2e` — requires the Compose stack up plus `PET_EMAIL`/`PET_PASSWORD`
  for an existing user (create a disposable one via CLI, see deployment gotchas below).
- Visual QA: `pnpm --filter @pet/web exec playwright test --config playwright.visual.config.ts` —
  stubs all API routes via `page.route`, runs against the Vite dev server, no stack needed.

## Gotchas that have already bitten

- **Orval ordinal renaming:** adding an alphabetically-earlier endpoint renames generated functions
  (`list`→`list1`→`list2`…, `delete1`→`delete2`…). After `api:generate`, re-check import aliases in
  every consuming feature file. Generated DTO fields are all optional in TS — coerce at render
  sites (`?? 0`, `as string`).
- **API config is fail-fast:** `rust/api/src/config.rs` requires `DB_HOST`, `DB_PORT`, `DB_NAME`,
  `DB_USER`, `DB_PASSWORD`, `DB_POOL_MAX`, `DB_POOL_MIN`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`.
  Local `cargo run` loads gitignored `rust/api/.env` via `dotenvy`; Compose/SnapDeploy inject env
  directly. Existing process env wins over `.env`.
- **Stale Compose images:** a running `rust-api` container keeps its old binary across `up -d`.
  After any backend change: `cd infra && docker compose build rust-api && docker compose up -d rust-api`.
- **CLI:** run the binary directly — `rust/api/target/release/pet-api <cmd>` (or `cargo run -- <cmd>`),
  not `docker compose exec`. Commands: `create-user`, `reset-password`, `issue-reset-code`,
  `list-users`.
- **Local Postgres is published at `127.0.0.1:5433`:** a foreign project once renamed our `users`
  table through it. Never point another app at the `expense` DB.
- **Auth calls:** pages must use `useAuth()` (`web/src/features/auth/auth-provider.tsx`), never the
  generated login/logout mutations directly (duplicated logout bug, fixed 2026-10-23). `logout()`
  uses `resetQueries()`, not `queryClient.clear()` (freezes observers).
- **Blank page after rebuild** can mean a broken/stale `web/dist` while all tests stay green
  (tests run against the dev server). Smoke `http://localhost/` and its `/assets/*` after rebuilds.
- Server state via TanStack Query only; no `useEffect` fetching. No `animation-fill-mode:
  both/forwards` on in-page wrappers (breaks dialog stacking under the fixed nav).

## Deployment (SnapDeploy, branch `java-to-rust`, verified 2026-12-05)

- The web container stays the **nginx image** (`Dockerfile` → `nginx -g daemon off;`, serves on `$PORT`):
  never set a custom Start Command on it — a `java -jar …` start command crashes (`java: not found`).
- The API is a **second container** built from Rust:
  - Root Directory: repo root (`.`) — `rust/api/Dockerfile` copies `rust/api/*` and
    `docs/openapi.json`, so it needs the root context.
  - Dockerfile: `rust/api/Dockerfile`; leave Start Command empty; port `8080`; health check
    `/actuator/health`.
  - Do **not** set Root Directory `api` / Dockerfile `api/Dockerfile` on this branch — those Java
    files were removed.
  - Env from `rust/api/src/config.rs`: required `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`,
    `DB_PASSWORD`, `DB_POOL_MAX`, `DB_POOL_MIN`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`; optional
    `SERVER_PORT`, `CORS_ALLOWED_ORIGINS`, `RATE_LIMIT_*`, `TESSERACT_*`, `RUST_LOG`, `LOG_FORMAT`.
    Use the Neon **direct** host (port 5432, no `postgresql://` in `DB_HOST`).
  - After the API is healthy, set its public URL as `API_ORIGIN` on the web container (nginx proxies
    `/api/*` there — prefer the proxy over `VITE_API_BASE_URL`; cookies stay same-origin).
- SnapDeploy builds the **pushed branch**, not this tree: commit `rust/api/Dockerfile`, `.dockerignore`,
  `infra/docker-compose.yml`, `infra/caddy/Caddyfile`, and `.github/workflows/ci.yml` together, and
  keep `package.json`/`pnpm-lock.yaml` in sync for `pnpm install --frozen-lockfile`.
- `neon login`/`neon deploy` need human browser auth — do not attempt unattended.

## Conventions (repo-specific)

- Comments, Javadoc, UI copy and error messages are **Indonesian**; identifiers are English. All
  user-facing strings go in `web/src/lib/strings.ts`.
- Java: package-by-feature under `com.fastwork/expense/`; DTOs are records; domain errors only via
  `ApiException` factories (`notFound`, `conflict`, …); DI is Lombok `@RequiredArgsConstructor`
  with `private final` fields (no `@Autowired`); complex reads use `JdbcClient` native SQL.
  pgjdbc cannot bind `Instant` — wrap in `OffsetDateTime` at UTC.
- Web: `~/` path alias → `web/src/`; 2-space, no semicolons, single quotes (Prettier);
  `import type` required; no floating promises (`void fn()`).
- Design tokens only — no literal hex in components; tokens/spec: `web/src/styles/index.css` +
  `docs/ui-ux-finance-mobile-first.md` (±4 px dimensions QA'd via `data-qa` attributes).
- Money is `bigint` rupiah everywhere (no floats); timestamps UTC; Flyway SQL migrations in
  `api/src/main/resources/db/migration/` (`V{n}__name.sql`, Indonesian comments).
- Git: branch `main`; Conventional Commits with scope (`feat(web): …`, `feat(api): …`,
  `docs(agent): …`); established pattern per task = one feature commit + one `docs(agent)` memory
  commit.

## Mandatory workflow

1. Read `.agent/README.md` and the memory docs relevant to the task; verify any memory claim that
   affects the work against current source/config. Check `git status` first — dated queue claims
   go stale fast (as of 2026-10-30: queue items 22–30 done and pushed, but an API auth
   audit-logging batch is uncommitted in the tree; the Neon wiring is committed, `f97da12`).
2. Scope the request; implement narrowly; no unrelated refactors or speculative abstractions.
3. Validate with the real commands above; report only what was actually run, with real results.
4. After meaningful changes, update the affected `.agent/*.md` so memory matches the final source
   (and the README index/queue when task state changes). Onboarding is `Complete` — do not redo it;
   if memory ever regresses to "pending", run the staged analysis described in `.agent/README.md`.
5. Never open or commit `infra/.env`, `infra/.env.bak-phone`, `infra/backups/*` secrets; never copy
   secrets into `.agent/`. Prefer current executable code over stale notes when sources conflict.
