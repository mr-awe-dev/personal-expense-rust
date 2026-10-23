# Configuration — personal-expense

Only variable **names** and defaults are recorded. No secret values are stored in this repository.

## Root

| File | Purpose |
|---|---|
| `package.json` | `packageManager: pnpm@10.15.0`; `engines.node >= 20.19`; scripts: `dev`, `build`, `lint`, `typecheck`, `test` (all delegate to `@pet/web`) |
| `pnpm-workspace.yaml` | packages: `web`; `onlyBuiltDependencies: esbuild, workbox-build` |
| `opencode.json` | `instructions: [".agent/README.md"]` |
| `.editorconfig`, `.gitattributes` | Formatting/line-ending policy (see `coding-conventions.md`) |

## API — `api/src/main/resources/`

| File | Content |
|---|---|
| `application.yml` | Base config: datasource URL/user/password, Hikari pool, JPA (`ddl-auto=validate`, `open-in-view=false`, UTC), Flyway (`baseline-on-migrate=false`), Spring Session JDBC (`table-name: SPRING_SESSION`, `initialize-schema: never`, 30 d), Jackson (`default-property-inclusion: non_null`, ISO dates), server (port, graceful shutdown, compression, `PET_SESSION` cookie), actuator (health only), springdoc paths, `app.security.hsts-enabled`, `app.cors.allowed-origins` |
| `application-dev.yml` | profile `dev`: HSTS off, DEBUG logs for `com.fastwork.expense` and `org.springframework.jdbc.core` |
| `application-prod.yml` | profile `prod`: springdoc api-docs + swagger-ui disabled; INFO/WARN logging |
| `application-test.yml` | profile `test`: HSTS off; datasource pointed at `jdbc:postgresql://localhost:5432/expense_test` (overridden by Testcontainers in `PostgresIntegrationTest`) |
| `application-openapi.yml` | profile `openapi`: Flyway off, `ddl-auto: none`, explicit `PostgreSQLDialect`, dummy datasource URL (`127.0.0.1:1`) — contract export needs no database |
| `application-cli.yml` | profile `cli`: `web-application-type: servlet`, banner off, `server.port: 0` |

### API environment variables

| Name | Default | Used by |
|---|---|---|
| `DB_HOST` | `localhost` | datasource URL |
| `DB_PORT` | `5432` | datasource URL |
| `DB_NAME` | `expense` | datasource URL |
| `DB_USER` | `expense` | datasource user |
| `DB_PASSWORD` | `expense` | datasource password |
| `DB_POOL_MAX` | `10` | Hikari `maximum-pool-size` |
| `DB_POOL_MIN` | `2` | Hikari `minimum-idle` |
| `SERVER_PORT` | `8080` | server port |
| `SESSION_COOKIE_SECURE` | `true` | `PET_SESSION` cookie `secure` flag |
| `HSTS_ENABLED` | `true` | `app.security.hsts-enabled` (HSTS header on/off) |
| `CORS_ALLOWED_ORIGINS` | *(empty)* | comma-separated origins; empty = no CORS mapping at all (same-origin via Caddy) |
| `PET_INITIAL_PASSWORD` | – | CLI password fallback (`api/src/main/java/com/fastwork/expense/cli/CliCommandRunner.java`) |
| `SPRING_PROFILES_ACTIVE` | `prod` | set in `infra/docker/api.Dockerfile` |

`app.security.hsts-enabled` and `app.cors.allowed-origins` are bound via
`@ConfigurationProperties` on `config/SecurityConfig` and `common/WebConfig`
(`@ConfigurationPropertiesScan` on `ExpenseApplication`).

## Web — `web/`

| Name / file | Purpose |
|---|---|
| `PET_API_TARGET` | Dev-server proxy target for `/api` (default `http://localhost:8080`), `web/vite.config.ts` |
| `VITE_API_BASE_URL` | Runtime API prefix; empty string = same-origin (`web/src/api/mutator.ts`, typed in `web/src/vite-env.d.ts`) |
| `PET_BASE_URL` | Playwright base URL (default `http://localhost`) |
| `PET_EMAIL`, `PET_PASSWORD` | Playwright login credentials |
| `web/.env`, `web/.env.local` | gitignored; not present in the repo |
| `web/.prettierrc.json` | formatting policy |
| `web/components.json` | shadcn/ui metadata (style `new-york`, baseColor `neutral`, cssVariables on) |

## Infrastructure — `infra/.env.example`

`DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_POOL_MAX`, `DOMAIN` (e.g. `127.0.0.1.sslip.io`),
`ACME_EMAIL`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`, `CORS_ALLOWED_ORIGINS`, `RETENTION_DAYS`
(default 14), `AGE_RECIPIENT`, `RCLONE_REMOTE`.

Compose also accepts `BACKUP_INTERVAL_SECONDS` (default 86400) and `ALLOW_DESTRUCTIVE_RESTORE`
(restore script guard). `DOMAIN`, `DB_PASSWORD` and `AGE_RECIPIENT` are **required** by
`docker-compose.yml` (`:?` syntax) — the stack refuses to start without them.

`infra/.env` and `infra/backups/` exist locally, are gitignored, and contain secrets. Do not open
them for memory purposes and never commit them.
