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
| `application.yml` | Base config: datasource URL/user/password, Hikari pool, JPA (`ddl-auto=validate`, `open-in-view=false`, UTC), Flyway (`baseline-on-migrate=false`), Spring Session JDBC (`table-name: SPRING_SESSION`, `initialize-schema: never`, **idle timeout 24 h** sejak 2026-11-12), Jackson (`default-property-inclusion: non_null`, ISO dates), server (port, graceful shutdown, compression, `PET_SESSION` cookie, **`forward-headers-strategy: none`** — IP klien hanya telemetri log), actuator (health only), springdoc paths, `app.security.hsts-enabled`, `app.cors.allowed-origins`, `app.rate-limit.*` (M5), `app.observability.{enabled,slow-threshold}` (D38 — literal defaults, no env placeholders) |
| `logback-spring.xml` | D38: `prod` → stdout JSON (`LoggingEventCompositeJsonEncoder` + `MonolithModuleJsonProvider`, UTC timestamp, MDC+markers, stacktrace→`exception`); `!prod` → text pattern with `rid=`/`uid=`; no file appenders |
| `application-dev.yml` | profile `dev`: HSTS off, DEBUG logs for `com.fastwork.expense` and `org.springframework.jdbc.core` |
| `application-prod.yml` | profile `prod`: springdoc api-docs + swagger-ui disabled; INFO/WARN logging |
| `application-test.yml` | profile `test`: HSTS off; **`app.rate-limit.enabled: false`** (M5 — tests that need the limiter re-enable it via `@SpringBootTest(properties=…)`); datasource pointed at `jdbc:postgresql://localhost:5432/expense_test` (overridden by Testcontainers in `PostgresIntegrationTest`) |
| `application-openapi.yml` | profile `openapi`: Flyway off, `ddl-auto: none`, explicit `PostgreSQLDialect`, dummy datasource URL (`127.0.0.1:1`) — contract export needs no database |
| `application-cli.yml` | profile `cli`: `web-application-type: servlet`, banner off, `server.port: 0` |

### API environment variables

Since 2026-10-26 `application.yml` has **no inline defaults** (`${DB_HOST}` etc. are required
placeholders — fail-fast when unset). The values come from:

- **Local run/tests:** dependency `me.paulschwarz:spring-dotenv:4.0.0` (runtime) loads
  **`api/.env`** (gitignored, CRLF tolerated) as an additional Spring PropertySource.
  A `me.xdrop:dotenv-maven-plugin` Maven plugin **does not exist on Maven Central** and broke
  `mvn install` — do not re-add it.
- **Tests/CI:** `application-test.yml` and `application-openapi.yml` are self-contained
  (explicit values for pool, cookie secure, CORS, receipt, rate-limit) so no `.env` is needed
  in CI.
- **Containers:** `infra/docker-compose.yml` api service passes every variable below with
  compose-level fallbacks (e.g. `${DB_POOL_MIN:-2}`, `${TESSERACT_LANGS:-ind+eng}`);
  `DB_PASSWORD` remains `${DB_PASSWORD:?…}`-required via `infra/.env`.

| Name | Compose fallback | Used by |
|---|---|---|
| `DB_HOST` | `db` | datasource URL |
| `DB_PORT` | `5432` | datasource URL |
| `DB_NAME` | `expense` | datasource URL |
| `DB_USER` | `expense` | datasource user |
| `DB_PASSWORD` | **required** | datasource password |
| `DB_POOL_MAX` | `10` | Hikari `maximum-pool-size` |
| `DB_POOL_MIN` | `2` | Hikari `minimum-idle` |
| `SERVER_PORT` | `8080` | server port |
| `SESSION_COOKIE_SECURE` | `true` | `PET_SESSION` cookie `secure` flag |
| `HSTS_ENABLED` | `true` | `app.security.hsts-enabled` (HSTS header on/off) |
| `CORS_ALLOWED_ORIGINS` | *(empty)* | comma-separated origins; empty = no CORS mapping at all (same-origin via Caddy) |
| `TESSERACT_BIN` | `tesseract` | `app.receipt.binary` (Scan Struk OCR binary) |
| `TESSERACT_LANGS` | `ind+eng` | `app.receipt.languages` |

`app.receipt` juga punya literal non-rahasia (bukan env): `psm: "6"` (page-segmentation mode
Tesseract) dan `debug-return-ocr-text: false` — bila true, respons scan menyertakan `ocrText`
mentah untuk diagnostik parser (non-prod only; override via
`APP_RECEIPT_DEBUG_RETURN_OCR_TEXT=true`).
| `RATE_LIMIT_ENABLED` | `true` | `app.rate-limit.enabled` (M5) |
| `RATE_LIMIT_GLOBAL_PER_MINUTE` | `60` | bucket global **satu per menit untuk seluruh percobaan** (D41; menggantikan `RATE_LIMIT_IP_PER_MINUTE` yang dihapus 2026-11-12 — IP bukan kunci keamanan) |
| `RATE_LIMIT_EMAIL_PER_WINDOW` | `5` | per-email attempts per fixed 15-minute window (M5) |
| `RATE_LIMIT_DELAY_BASE_MS` | `500` | base of the progressive post-failure delay (M5, 0 disables) |
| `RATE_LIMIT_DELAY_MAX_MS` | `8000` | cap of the progressive delay (M5) |
| `PET_INITIAL_PASSWORD` | – | CLI password fallback (`api/src/main/java/com/fastwork/expense/cli/CliCommandRunner.java`) |
| `SPRING_PROFILES_ACTIVE` | `prod` | set in `infra/docker/api.Dockerfile` |
| `EMAIL_ENABLED` | `false` | `app.email.enabled` — true → Brevo pengirim (`email/EmailConfig.java`), false → `NoopEmailSender` (step 1 forgot-password 503) |
| `EMAIL_API_KEY` | – | Brevo SMTP API key (rahasia — jangan ke git); fail-fast saat enabled tanpa key |
| `EMAIL_FROM` | – | email pengirim terverifikasi di Brevo; fail-fast saat enabled tanpa nilai |
| `EMAIL_FROM_NAME` | `Personal Expense` | nama pengirim (fallback ke `EMAIL_FROM` bila kosong) |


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

Compose also accepts `BACKUP_INTERVAL_SECONDS` (default 86400), `ALLOW_DESTRUCTIVE_RESTORE`
(restore script guard) and `DB_EXPOSE_PORT` (default **5433** — host-only port published as
`127.0.0.1:<port>:5432` since 2026-10-24 so GUI clients like DBeaver can reach the local DB; not
in `.env.example` yet, optional). `DOMAIN`, `DB_PASSWORD` and `AGE_RECIPIENT` are **required** by
`docker-compose.yml` (`:?` syntax) — the stack refuses to start without them.

`infra/.env` and `infra/backups/` exist locally, are gitignored, and contain secrets. Do not open
them for memory purposes and never commit them.
