# Known Issues & Limitations — personal-expense

Verified against the source during onboarding and the consistency audit (both 2026-10-21). The
follow-up fixes of 2026-10-23 are recorded under "Resolved" below.

## Open issues

### 1. `docs/SKILL-UI-UX.md` does not match this project
That document describes a **different** finance app (screens "AI Insights" and "Goals"), mandates
blue tokens (`--primary-500: #0DB1E8`) and custom SVG charts, and requires reference images at
`docs/reference/*.png` — **which do not exist in the repository**. The implemented theme is teal
(`--primary: oklch(0.51 0.1 185)` in `web/src/styles/index.css`) and uses Radix/shadcn-style
components.
*Impact:* medium — following it literally would contradict the current design system.
*Workaround:* treat `docs/SKILL-UI-UX.md` as optional inspiration; the functional spec v5 and the
existing tokens/components are the source of truth. The document itself says the reference images
win over the text, and that a missing reference means "stop and ask the user".

### 2. Git remote/push not configured
The initial commit `e824a18` exists on branch `main`, but `git remote -v` is empty, so the history
has never been pushed. Add a remote (`git remote add origin <url>`) before pushing.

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
*Fix:* the page now uses `useMutation({ mutationFn: logoutSession })`; only the auth provider calls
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

## Environment limitations (not code defects)

- **Java works only when invoked by full path.** `C:\Program Files\Java\jdk-21\bin\java.exe
  -version` completes and reports JDK **21.0.9**. The Oracle `javapath` shim that `java` resolves to
  by default hangs in this sandbox, and `JAVA_HOME` is unset — set `JAVA_HOME` and `PATH`
  explicitly before running Maven. Apache Maven **3.9.16** is installed at
  `C:\Program Files\Maven\apache-maven-3.9.16` (`mvn.cmd`). The API suite (`mvn verify`) has
  **not** been run yet.
- **Docker daemon was not reachable** on 2026-10-23 (`docker info` timed out; the CLI exists at
  `C:\Program Files\Docker\Docker\resources\bin\docker.exe`). The Testcontainers-based API tests
  and the Compose stack therefore remain unverified locally.

## Known implementation gaps (intentional, tracked by the milestone plan)

- Only `users` has a JPA entity. `categories`, `budgets`, `closings` and `transactions` exist in
  the schema (`V1__core_schema.sql`) but have no entities, services or controllers.
- The web pages "Hari Ini", "Transaksi" and "Ringkasan" are placeholders (M1–M3 pending).
- Quick-add, offline outbox, login rate limiting (Bucket4j), Excel export (POI), server-side
  aggregation and closing/export endpoints are specified but absent.
- The Quick-Add FAB only shows a toast (`STRINGS.quickAdd.comingSoon`).

## Spec ↔ implementation divergences (informational, not bugs)

| Spec | Implementation | Note |
|---|---|---|
| §6 enum mapping via `@JdbcTypeCode(SqlTypes.NAMED_ENUM)` | custom `@JdbcType` classes + `AttributeConverter`s (`api/src/main/java/com/fastwork/expense/config/`, `common/TxTypeConverter`, `user/UserRoleConverter`, `budget/BudgetPeriodConverter`) | Different but working; the custom type also fixes `citext` binding. |
| §3 Orval also generates Zod schemas | Orval generates TS types + react-query hooks only (`web/orval.config.ts`) | No Zod-from-OpenAPI pipeline. |
| §3/§9 `JdbcClient` / native SQL aggregation | plain Spring Data JPA so far | Will matter when summary endpoints arrive. |
| §6 transaction ID may be client-generated | `UuidV7` exists but is only used server-side for user IDs | Needed for idempotent upsert in M1. |

## Documentation gaps

- No README at the repository root; `SETUP.md` covers the agent kit, not the app.
- No runbook for "first user creation" outside `infra/` and the CLI code.
- No documented local Postgres bootstrap other than `infra/docker-compose.yml`.
