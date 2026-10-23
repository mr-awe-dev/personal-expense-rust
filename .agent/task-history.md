# Task History — personal-expense

Concise record of meaningful tasks and the validation that was actually performed.

## 2026-10-21 — First-run onboarding / project memory bootstrap

**Scope:** inspect the repository and build the persistent memory under `.agent/`. No application
behavior was changed.

**Actions**
- Read `AGENTS.md`, `.agent/README.md`, `opencode.json`, root manifests
  (`package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, `.editorconfig`,
  `.gitattributes`).
- Inspected `api/` (34 main Java sources + 6 YAML configs + 2 Flyway migrations + 4 test classes),
  `web/` (entry, router, providers, features, components, lib, generated client, configs, tests),
  `docs/` (functional spec v5, `openapi.json`, `SKILL-UI-UX.md`), `infra/` (compose, Caddyfile,
  both Dockerfiles, backup/restore scripts, `.env.example`), and `.github/workflows/ci.yml`.
- Reconciled the spec (docs §1–§12) against the implementation and recorded the divergences.
- Created the memory documents listed in `.agent/README.md` (no pre-existing memory documents
  existed besides the index).

**Validation actually performed**
| Command | Result |
|---|---|
| `pnpm --filter @pet/web test` | passed — 2 files, 9 tests |
| `pnpm --filter @pet/web typecheck` | passed |
| `pnpm --filter @pet/web lint` | passed |
| `pnpm --filter @pet/web build:check` | passed — initial JS 122.6 kB gzip (budget 150 kB) |
| `pnpm --filter @pet/web api:generate` | passed — regenerated client identical to the committed one (no drift) |

**Not performed (blocked)**
- `mvn verify` / API tests: `java -version` hangs in this environment and `JAVA_HOME` is unset.
- Docker/Testcontainers-backed API tests and the Compose stack: not exercised.

**Files created:** `.agent/{project-overview,architecture,project-structure,tech-stack,
coding-conventions,business-logic,data-model,api-reference,integrations,configuration,testing,
deployment,known-issues,decisions,task-history}.md`.
**Files updated:** `.agent/README.md` (onboarding status + index).

**Known issues recorded:** duplicate logout request on the Settings page; stale `web/pnpm-lock.yaml`;
`docs/SKILL-UI-UX.md` mismatch (missing reference images, conflicting palette); git repo has no
commits yet.

## 2026-10-21 — Final consistency audit of `.agent/`

**Scope:** re-check every memory claim against the current source/config and fix proven
inaccuracies. No application code changed.

**Findings and corrections**
| Finding | Evidence | Action |
|---|---|---|
| `tech-stack.md` claimed react-router v7 | `pnpm-lock.yaml` resolves `react-router` 8.4.0 | corrected to 8.4.0 |
| `testing.md` / `coding-conventions.md` recommended `mvn -pl api verify` | no `pom.xml` at the repository root (`Test-Path pom.xml` = false); `api/pom.xml` is standalone | replaced with `mvn verify` inside `api/` |
| CI `api` job runs `mvn -B verify` from the repository root | `.github/workflows/ci.yml:20`; no root pom | new known issue recorded; CI file itself left unchanged |
| `task-history.md` counted "40 Java sources" | actual count is 34 main + 4 test | corrected |
| Dependency versions re-read from `pnpm-lock.yaml` | tailwindcss 4.3.3, eslint 10.13.0, prettier 3.9.10, vite-plugin-pwa 2.0.0 | `tech-stack.md` versions made explicit |
| `web/pnpm-lock.yaml` really is not gitignored | `git check-ignore -v web/pnpm-lock.yaml` → no match (exit 1) | known issue confirmed as accurate, kept |
| M1–M4 implementation status consistent across files | only `users` has a JPA entity; three web pages are placeholders | no change needed |
| Six memory files contained mojibake (`â€”` instead of `—`) | the first pass rewrote them through a PowerShell `Get-Content -Raw` (CP1252) → `WriteAllText` (UTF-8) round trip | detected by decoding each file as UTF-8 and reversing the CP1252 misinterpretation; verified 0 replacement characters and correct codepoints (U+2014) afterwards |

**Validation re-run during this audit**
| Command | Result |
|---|---|
| `pnpm --filter @pet/web test` | passed — 2 files, 9 tests |
| `pnpm --filter @pet/web typecheck` | passed |
| `pnpm --filter @pet/web lint` | passed |
| memory path-reference sweep (63 full paths) | all resolve except the intentionally unimplemented `/export/backup.json` |

**Not performed (unchanged limitation):** the API build/test suite still cannot run here
(`java -version` hangs, `JAVA_HOME` unset). Docker was not exercised.

**Files updated:** `.agent/{tech-stack,testing,coding-conventions,task-history,known-issues,api-reference,architecture,README}.md`
(the last two for the CI-drift caveat; plus the encoding repair touched
`{api-reference,architecture,data-model,integrations,known-issues,project-overview}.md`).

## 2026-10-23 — Fix CI `api` job, duplicate logout, stale lockfile, root scripts

**Scope:** resolve the open defects recorded in `known-issues.md`; no feature work.

**Changes**
- `.github/workflows/ci.yml` — `api` job changed from `mvn -B verify` (repository root, no POM) to
  `cd api && mvn -B -ntp verify`; error hint changed from `mvn -pl api verify` to
  `cd api && mvn -B verify`. The OpenAPI drift check still runs from the root, where
  `OpenApiExportTest` writes `docs/openapi.json`.
- `web/src/features/settings/settings-page.tsx` — removed the direct generated `logout` mutation;
  `useMutation({ mutationFn: logoutSession })` now sends a single `POST /api/v1/auth/logout` via
  `web/src/features/auth/auth-provider.tsx` (which still clears the query and IndexedDB caches).
- `web/pnpm-lock.yaml` — deleted (stale standalone lockfile); `web/pnpm-lock.yaml` added to
  `.gitignore`.
- `package.json` (root) — five scripts filtered the non-existent package `@pet-web`; corrected to
  `@pet/web`. Confirmed beforehand: `pnpm --filter @pet-web lint` printed
  "No projects matched the filters".

**Validation actually performed**
| Command | Result |
|---|---|
| `pnpm --filter @pet/web typecheck` | passed |
| `pnpm --filter @pet/web lint` | passed |
| `pnpm --filter @pet/web test` | passed — 2 files, 9 tests |
| `pnpm --filter @pet/web build:check` | passed — initial JS 122.6 kB gzip (budget 150 kB) |
| `pnpm install --frozen-lockfile` (root) | passed — 2 workspace projects, lockfile up to date |
| `pnpm test` (root) | passed — delegated to `@pet/web`, 9/9 tests |
| `pnpm lint` (root) | passed — delegated to `@pet/web` |
| `pnpm --filter @pet-web lint` | failed as expected — proved the root-script bug |

**Not performed:** `mvn verify`. JDK 21.0.9 works when called by full path
(`C:\Program Files\Java\jdk-21\bin\java.exe`), Maven 3.9.16 is installed, but `docker info` timed
out, so the Testcontainers tests (and therefore the CI `api` fix) were not executed locally.

**Memory updated:** `known-issues.md`, `testing.md`, `README.md`, `project-structure.md`,
`coding-conventions.md`, `api-reference.md`, `architecture.md`, `task-history.md`.

**Still open:** `docs/SKILL-UI-UX.md` mismatch; the repository still has no commits.

## 2026-10-23 — `.gitignore` hardening

**Scope:** close three gaps found while auditing what the first commit would include. No application
code changed.

**Changes (`.gitignore`)**
- `.env.local` replaced by `.env.*`, with `!.env.example` to keep the template committable — this
  also covers variants such as `infra/.env.production`.
- `infra/backups/` changed to `infra/backups/*` + `!infra/backups/.gitkeep`, so the directory exists
  after a clone while keys and dumps stay ignored (`*.key`, `*.age`).
- Added `*.log` (root-level logs such as `pnpm-debug.log`).

**Validation actually performed** (`git check-ignore -q`, `git ls-files --others --exclude-standard`)
| Path | Result |
|---|---|
| `infra/.env`, `infra/.env.production`, `infra/backups/backup.key`, `infra/backups/*.dump.age` | ignored |
| `api/logs/x.log`, `pnpm-debug.log` | ignored |
| `infra/.env.example`, `infra/backups/.gitkeep` | **not** ignored |
| `docs/openapi.json`, `web/src/api/generated/pet.ts` | **not** ignored (intentional) |

Candidate files for the first commit: 153 (was 152; `.gitkeep` is now tracked by design). No private
keys, AGE secrets or cloud keys were found in any committable file.

## 2026-10-23 — Initial commit

**Scope:** create the repository's first commit (requested by the user). No application code changed.

- Staged with `git add -A`: 153 files, 17 312 insertions.
- Commit `e824a18` — `chore: initial commit (M0 auth, PWA shell, CI, infra)` — on branch `main`.
- Verified the staged set excludes `infra/.env`, `infra/backups/backup.key`, `*.dump.age`,
  `api/target/`, `node_modules/`, `web/dist/` and `web/test-results/`; it includes
  `infra/.env.example` and `infra/backups/.gitkeep`.
- `git diff --cached --check` flagged trailing whitespace in the generated
  `web/src/api/generated/pet.ts`; left unchanged because the file is Orval output, not hand-edited.
- **Push not possible:** `git push` fails with `fatal: No configured push destination` because
  `git remote -v` is empty. No remote URL is recorded anywhere in the repository.

**Memory updated:** `known-issues.md`, `coding-conventions.md`, `README.md`, `task-history.md`.
