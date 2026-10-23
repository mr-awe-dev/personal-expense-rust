# Agent Memory Index — personal-expense

## Purpose

This is the index and workflow for the persistent project knowledge base. OpenCode loads this file as an instruction through the root `opencode.json`. The root `AGENTS.md` defines the repository-wide task workflow. At the start of each task, load the memory notes relevant to the request and verify important facts against current source code.

## Initial status

- **Onboarding status:** **Completed with limitations** — the full source-code analysis was
  performed on 2026-10-21 and re-checked in a consistency audit on the same day. Every meaningful
  area of the repository has been read; what remains unverified is **runtime behaviour of the API**
  (Maven could not be started in this environment) — see "Remaining gaps".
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
- The API build and test suite (`mvn verify`) has **not** been executed yet. JDK 21.0.9 works when
  called by full path (`C:\Program Files\Java\jdk-21\bin\java.exe`) and Maven 3.9.16 is installed,
  but the default `java` shim hangs and `JAVA_HOME` is unset. The API behaviour recorded in the
  memory comes from reading the source, not from a live run.
- Docker availability and the Compose stack were not exercised; `docker info` timed out on
  2026-10-23. The Testcontainers-based API tests and the e2e job were never executed locally.
- `docs/SKILL-UI-UX.md` cannot be verified against its reference images because
  `docs/reference/*.png` does not exist in the repository.
- No feature code exists yet for categories, transactions, budgets, summary, closing or export;
  those areas are recorded as specified-but-unimplemented in `business-logic.md` and
  `known-issues.md` rather than as inspected implementation.
- Initial commit `e824a18` exists on `main`, but **no remote is configured**, so nothing has been
  pushed and there is no established commit-message convention beyond that commit.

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

1. **Push the repository** — `git remote add origin <url>` then `git push -u origin main`. Blocked
   until a remote URL and credentials exist (see `known-issues.md` issue 2).
2. **Run the API suite once** — set `JAVA_HOME`/`PATH` to `C:\Program Files\Java\jdk-21\bin` (the
   default `java` shim hangs) and run `cd api && mvn -B -ntp verify`. Without Docker the
   Testcontainers tests self-skip (`disabledWithoutDocker = true` in
   `api/src/test/java/com/fastwork/expense/PostgresIntegrationTest.java`), but `OpenApiExportTest`
   still refreshes `docs/openapi.json`, which validates the 2026-10-23 CI fix end-to-end and the
   Spotless `apply` binding. **Update `testing.md` and `known-issues.md` after running.**
3. **Verify the Docker daemon** — `docker info` timed out on 2026-10-23; retry and, if reachable,
   run the container-based tests or the Compose stack, then re-run `mvn verify` in full.
4. **Resolve `docs/SKILL-UI-UX.md`** — it describes a different app with a conflicting palette;
   either align it with the implemented teal tokens (`web/src/styles/index.css`) or mark it explicitly
   non-normative (see `known-issues.md` issue 1).
5. **Start milestone M1** — categories/sources + Quick-Add + transaction list with idempotent
   upsert; milestone map in `business-logic.md` and spec §11.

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

**Current status: `Completed with limitations`.** All meaningful areas of the repository have been
read from source. The remaining limitations are environmental (the API suite has not been run and
the Docker daemon was unreachable), not gaps in the analysis; they are listed under "Remaining gaps
/ to verify later" and must stay visible in future tasks. If a future task opens the API or Docker,
update the status and `testing.md` with the commands that were actually run.
