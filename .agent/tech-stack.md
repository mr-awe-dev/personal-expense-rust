# Tech Stack — personal-expense

Versions below were read from manifests and lockfiles, not guessed. Where a manifest pins `latest`,
the resolved version in `pnpm-lock.yaml` is given in parentheses.

## Toolchain / runtimes

| Area | Version | Evidence |
|---|---|---|
| Node.js | `>=20.19` (local: v20.19.0) | `package.json` `engines`, `web/package.json` `engines` |
| pnpm | `10.15.0` (exact, `packageManager`) | `package.json`, CI `pnpm/action-setup@v4` |
| Java | 21 (`java.version`) | `api/pom.xml` |
| Maven | 3.9.16 (wrapper distribution) | `api/.mvn/wrapper/maven-wrapper.properties` |
| PostgreSQL | 17 (`postgres:17-alpine`) | Testcontainers base, `infra/docker-compose.yml`, CI service |

## Backend (`api/`)

- Spring Boot **3.5.16** (`spring-boot-starter-parent`), artifact `com.fastwork:personal-expense-api:0.0.1-SNAPSHOT`.
- Java **21**, Spring Web MVC (not WebFlux) with virtual threads (`spring.threads.virtual.enabled=true`).
- Spring Security (session + CSRF + Argon2id), `spring-session-jdbc` (PostgreSQL session store).
- Spring Data JPA / Hibernate (`ddl-auto=validate`, `open-in-view=false`, UTC JDBC time zone, batch fetch 50).
- Flyway `flyway-core` + `flyway-database-postgresql`.
- springdoc-openapi `2.8.17` (`springdoc-openapi-starter-webmvc-ui`), OpenAPI 3.1.
- BouncyCastle `bcprov-jdk18on` 1.81 (required by Argon2).
- Bucket4j `com.bucket4j:bucket4j-core` **8.10.1** — in-memory login rate limiter
  (`auth/LoginRateLimiter.java`, added in M5; config `app.rate-limit.*` in `application.yml`).
- Apache POI **5.4.1** (`org.apache.poi:poi-ooxml`) — XLSX export for closings, SXSSF writer
  (`closing/ClosingExcelWriter.java`, added in M4).
- PostgreSQL JDBC driver (runtime scope).
- `spring-boot-starter-aop` + `net.logstash.logback:logstash-logback-encoder` **8.1** — structured
  JSON logging and slow-operation aspect (`observability/`, D38, added 2026-10-26).
- `me.paulschwarz:spring-dotenv` **4.0.0** (runtime, added 2026-10-26) — loads `api/.env`
  as a Spring PropertySource so the now-defaultless `application.yml` placeholders resolve locally.
- Project **Lombok** (Boot-managed **1.18.46**, `optional`, `annotationProcessorPaths` in
  `maven-compiler-plugin`, added 2026-10-26) — `@RequiredArgsConstructor` replaces explicit
  constructors on all Spring beans (see `coding-conventions.md`).
- Spring Boot Actuator — only `health` exposed, `show-details: never`.
- Validation: Jakarta Bean Validation on request records.
- Testing: `spring-boot-starter-test` (JUnit 5, AssertJ, Mockito), `spring-security-test`, Testcontainers `1.21.3` (junit-jupiter + postgresql).
- Formatting: Spotless plugin **3.0.0**, google-java-format **AOSP** style, import order `java,javax,jakarta,org,com,static`, `removeUnusedImports`; also formats `.sql` under `src/{main,test}/resources`.
- Layered Spring Boot jar (`spring-boot-maven-plugin` `<layers><enabled>true</enabled>`).

## Frontend (`web/`)

- Vite **8.3.4**, `@vitejs/plugin-react` 6.1.2, `vite-plugin-pwa` (Workbox, `generateSW`).
- React **19.3.1** + React DOM 19.3.1, TypeScript **~6.0.3** (`strict`, `noUncheckedIndexedAccess`,
  `noUnusedLocals`, `verbatimModuleSyntax`, `erasableSyntaxOnly`).
- Tailwind CSS **4.3.3** via `@tailwindcss/vite` 4.3.3 (no `tailwind.config.js`; theme in `web/src/styles/index.css`).
- Font: `@fontsource-variable/plus-jakarta-sans` **5.3.0** (variable, latin subset, self-hosted;
  normative per `docs/ui-ux-finance-mobile-first.md` §3.1 since the 2026-10-24 re-skin, D32).
- Routing: `react-router` **8.4.0** (`createBrowserRouter` from `react-router`, `RouterProvider` from
  `react-router/dom`).
- Server state: TanStack Query v5 (5.104.4) + `@tanstack/react-query-persist-client` +
  `@tanstack/query-async-storage-persister`, storage via `idb-keyval` 6.3.0.
- Forms: `react-hook-form` 7.90.0 + `zod` 4.6.7 + `@hookform/resolvers` 6.0.0.
- UI primitives: `class-variance-authority`, `clsx`, `tailwind-merge`, `@radix-ui/react-slot`,
  `@radix-ui/react-label`, `lucide-react` 1.59.0. `web/components.json` carries shadcn/ui metadata.
- Icons: `lucide-react` only, plus one **custom inline SVG** (`components/ui/hexagon-icon.tsx`,
  the §8 settings hexagon) — no icon packs beyond lucide. `CalendarPen` does not exist in
  lucide-react 1.59.0, so the §6.2 red suggestion uses the documented fallback `CalendarCog`.
- API client generation: **orval 7.21.0**, `client: 'react-query'`, `httpClient: 'fetch'`, custom
  mutator `web/src/api/mutator.ts` (`petMutator`).
- Unit testing: **Vitest 4.1.12** + `@vitest/coverage-v8` + jsdom 26 + `@testing-library/*`.
- E2E: **Playwright 1.64.1**, `devices['Pixel 7']`, Chromium only.
- Lint/format: ESLint **10.13.0** flat config (typescript-eslint 8.71.2 type-checked,
  `eslint-plugin-jsx-a11y` 6.10.2, `react-hooks` 7.1.1, `react-refresh` 0.5.7,
  `eslint-config-prettier` 10.1.8), Prettier **3.9.10** + `prettier-plugin-tailwindcss` 0.8.1.
- PWA: `vite-plugin-pwa` **2.0.0** `registerType: 'autoUpdate'`, `workbox-window` 7.4.1.

## Infrastructure

- Docker: `postgres:17-alpine`, `caddy:2-alpine`, `alpine:3.21` (backup image),
  `maven:3.9-eclipse-temurin-21`, `eclipse-temurin:21-jre-jammy`.
- Caddy 2 as reverse proxy + static server + automatic TLS (ACME).
- Backup: `pg_dump` (format custom) + `age` 1.2.1 encryption + optional `rclone` (S3-compatible).
- GitHub Actions (`.github/workflows/ci.yml`): `actions/checkout@v5`, `actions/setup-java@v5`
  (temurin 21), `actions/setup-node@v5` (node 20.19), `pnpm/action-setup@v4` (10.15.0),
  `docker/setup-buildx-action@v3`, `docker/build-push-action@v6`.

## Notable absences (spec §9 mentions them, code does not contain them)

- **Bucket4j** — no rate limiting (not in `api/pom.xml`).
- **Apache POI** — no Excel export.
- **TanStack Table / Recharts** — no table/chart libraries; `docs/SKILL-UI-UX.md` even forbids chart libraries.
- **Zod schemas from Orval** — Orval generates TS types + react-query hooks only.
- **JdbcClient / native SQL aggregations** — API currently uses plain Spring Data JPA.
