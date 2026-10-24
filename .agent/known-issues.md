# Known Issues & Limitations — personal-expense

Verified against the source during onboarding and the consistency audit (both 2026-10-21), the
2026-10-23 follow-up fixes, the M1 implementation pass (2026-10-23/24) and the M2 pass
(2026-10-24).

## Open issues

### 2. Push blocked: pusher `yand06` has no permission on `mr-awe-dev/personal-expense`
The remote is now configured (`git remote -v`: origin = `https://github.com/mr-awe-dev/personal-expense.git`),
but `git push -u origin main` fails with `403 Permission to mr-awe-dev/personal-expense.git denied
to yand06`. The local Windows credential store is authenticated as the GitHub account `yand06`,
which has no push access to that repository.
*Fix (user-side):* either sign in with the `mr-awe-dev` account (Windows: "Credential Manager" →
`git:https://github.com`), grant the `mr-awe-dev` repo to `yand06` (Settings → Collaborators), or
use an SSH remote with the correct key. No repo-side change is needed.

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
*Fix:* the container now starts once per JVM in a static block (`DockerClientFactory.instance()
.isDockerAvailable() && !POSTGRES.isRunning()` guard); `@Container`/`@Testcontainers` lifecycle and
`withReuse(true)` were removed. A full `mvn clean verify` afterwards passed 41/41.

### `findByIdAndUserId` arguments were swapped
Spring Data binds derived-query parameters positionally, but `CategoryService` and
`TransactionService` called the `[id, userId]`-ordered repository methods as `(userId, id)`, so
rename/delete/ownership checks always missed and returned 404 (or 409 for the wrong user).
*Fix:* argument order corrected in both services; covered by the M1 flow tests.

### `GET /transactions` totals SQL produced `wheret.…`
The `totals()` text block ended with `where """`, so appending the condition string produced
`wheret.closing_id …` → `BadSqlGrammarException` and a 500 for every list request.
*Fix:* text blocks end with a plain `"""` and the `" where " + where` concatenation adds the space.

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

### `docs/SKILL-UI-UX.md` did not match this project (formerly issue 1)
The document described a different finance app (Dashboard / AI Insights / Goals with a blue
`--primary-500: #0DB1E8` palette and custom SVG charts) and required reference images at
`docs/reference/*.png` that did not exist. The implemented project uses teal tokens
(`--primary: oklch(0.51 0.1 185)` in `web/src/styles/index.css`) and Radix/shadcn-style components.
*Fix:* the file was kept as a historical/non-normative reference and a prominent notice was added at
the top explaining the mismatch. The functional spec v5 and the existing tokens/components remain
the source of truth.

## Environment notes (updated 2026-10-23)

- **Java/Maven.** The API suite (`mvn verify`) was successfully run inside `api/` by setting
  `JAVA_HOME` to `C:\Program Files\Java\jdk-21` and prepending `C:\Program Files\Java\jdk-21\bin` and
  `C:\Program Files\Maven\apache-maven-3.9.16\bin` to `PATH`. JDK **21.0.9** and Maven **3.9.16**
  were used. The default Oracle `javapath` shim still hangs, so always set the environment variables.
- **Docker.** Docker Desktop was started and `docker info` succeeded. Testcontainers-based API tests
  ran as part of `mvn verify` (41/41 green after the M1 suite: 13 auth + 10 categories +
  14 transactions + 3 UUIDv7 + 1 OpenAPI). The Compose stack was observed healthy and running on the
  daemon around 23:30 local time (api/db/caddy containers `Up ~1h`, `docker ps`) — it was started
  outside this session, so its behavior from this project was not exercised end-to-end.

## Known implementation gaps (intentional, tracked by the milestone plan)

- M1–M4 (categories, transactions, quick-add, budgets, "Hari Ini", summary & dashboard, closing +
  Excel export + reopen) are implemented; **not yet implemented**: offline outbox, encrypted
  backup/restore of `backup.json`, import, login rate limiting.
- Category-filtered transaction list (the `categoryId` query param) is supported by the API but not
  yet exposed in the UI.
- `PATCH /me` treats a `null` field as "no change", so there is no way to remove an existing daily
  limit from the UI (setting 0 is possible but means "zero allowance", not "no limit").
- Real quick-add submits are confirmed-then-invalidated rather than optimistic (the offline queue
  that would make them instant is M5).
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

| Spec | Implementation | Note |
|---|---|---|
| §6 enum mapping via `@JdbcTypeCode(SqlTypes.NAMED_ENUM)` | custom `@JdbcType` classes + `AttributeConverter`s (`api/src/main/java/com/fastwork/expense/config/`, `common/TxTypeConverter`, `user/UserRoleConverter`, `budget/BudgetPeriodConverter`) | Different but working; the custom type also fixes `citext` binding. |
| §3 Orval also generates Zod schemas | Orval generates TS types + react-query hooks only (`web/orval.config.ts`) | No Zod-from-OpenAPI pipeline. |
| §3/§9 `JdbcClient` / native SQL aggregation | The transaction list/upsert/totals (M1), budgets/today (M2), summary (M3) and closing (M4) use `JdbcClient` native SQL | Matches the spec direction. |
| §6 transaction ID may be client-generated | Implemented in M1 (`web/src/lib/uuid-v7.ts` + `TransactionService.upsert`) | Resolves the former divergence. |
| §5.1 FR-QA-02 optimistic insert | Server-confirmed + immediate invalidation | Acceptable until the M5 offline queue. |
| §5.6/§9 summary charts (spec mentions Recharts) | Hand-rolled SVG Donut/TrendChart (`web/src/features/summary/charts.tsx`, decision D25) | Bundle-friendly; a11y via text lists next to each chart. |
| §11/close "streaming" Excel export | POI SXSSF workbook assembled into one `byte[]` (`closing/ClosingExcelWriter`) | SXSSF keeps row memory bounded; the per-user export is small. Verified by POI-based test parsing (M4). |

## Notes during the M4 implementation pass (not bugs)

- **Orval ordinal renumbering is expected on every alphabetically-earlier endpoint addition.** After
  M4: `list`=closings, `list1`=categories, `list2`=transactions (`List2Params/Sort/Type`),
  `list3`=budgets. Orval also keeps stray exports (`listParams`, `listType`, stale `list1Sort`)
  in `web/src/api/generated/` — unused, harmless; do not "fix" them manually.
- Generated DTO fields are **optional** in the TS models (`periodStart?: string`,
  `txCount?: number`), so consuming code needs `?? 0` / `as string` coercions at render sites —
  orval makes no non-optional property distinction. Precedent: `budget.categoryId as string` in
  `categories-page.tsx`.
- The preview range defaults are **render-derived** (state `typedFrom/typedTo` + fallback to
  `preview.from/to`); an effect with `setState` is rejected by the `react-hooks/set-state-in-effect`
  lint rule. Clearing either date input clears both (the preview reverts to the server default).

## Documentation gaps

- No README at the repository root; `SETUP.md` covers the agent kit, not the app.
- No runbook for "first user creation" outside `infra/` and the CLI code.
- No documented local Postgres bootstrap other than `infra/docker-compose.yml`.
