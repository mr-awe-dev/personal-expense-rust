# Integrations — personal-expense

Only a few external integrations exist; most planned ones (Sentry/GlitchTip, email, S3 direct)
are **not** implemented.

## Implemented

| Integration | Where | Notes |
|---|---|---|
| PostgreSQL 17 | `api/src/main/resources/application.yml`, `infra/docker-compose.yml` | Only persistent store; also holds Spring Session tables. Flyway owns the schema. |
| Caddy 2 (reverse proxy + TLS) | `infra/caddy/Caddyfile` | Automatic HTTPS via ACME; proxies `/api/*`, `/actuator/*`, `/swagger-ui*`, `/v3/api-docs*` to `api:8080`; serves `web/dist` with SPA fallback. |
| `age` (encryption) | `infra/scripts/backup.sh`, `infra/docker/backup.Dockerfile` | Dumps are encrypted with a public recipient key (`AGE_RECIPIENT`) before leaving the host. |
| `rclone` (optional off-box copy) | `infra/scripts/backup.sh` | Enabled only when `RCLONE_REMOTE` is set; target is an S3-compatible bucket. |
| `pg_dump` / `pg_restore` | `infra/scripts/backup.sh`, `infra/scripts/restore.sh` | Custom-format dumps; restore is guarded by `RESTORE_DB` + `ALLOW_DESTRUCTIVE_RESTORE`. |
| GitHub Actions | `.github/workflows/ci.yml` | CI only; no deployment job exists (deployment is manual Docker Compose on a VPS). |
| springdoc / Swagger UI | `api/src/main/java/com/fastwork/expense/common/OpenApiConfig.java` | `/v3/api-docs` + `/swagger-ui.html`; disabled in the `prod` profile. Compose defaults `SPRING_PROFILES_ACTIVE=dev` (`infra/docker-compose.yml`) so Swagger is reachable via Caddy at `{$DOMAIN}/swagger-ui.html` (2026-10-31); set the env var to `prod` for deployments. |
| Actuator health | `api/src/main/resources/application.yml` | Only `health` exposed, details hidden; used by the Docker healthcheck and Caddy. |

## Browser-side integrations

- **PWA / Workbox** (`vite-plugin-pwa`): precaches the app shell, `registerType: 'autoUpdate'`,
  `navigateFallback: '/index.html'`, denylist `/api/`, `/v3/`, `/actuator/`.
  `web/src/main.tsx` calls `registerSW({ immediate: true })`.
- **IndexedDB** (`idb-keyval`): TanStack Query cache persistence under key `pet:react-query-cache`
  (`web/src/lib/persist.ts`) and the offline outbox under `pet:outbox` (`web/src/lib/outbox.ts`, M5).
- **Intl APIs**: currency and date formatting use the built-in `Intl` — no external locale or
  date library (`web/src/lib/format.ts`).
- No analytics, no error tracking, no push notifications. **Self-hosted variable font since the
  2026-10-24 re-skin**: `@fontsource-variable/plus-jakarta-sans` (latin subset, `font-display: swap`,
  bundled by Vite and precached by the PWA — no third-party font CDN).

## Not implemented / Needs Investigation

- ~~Login rate limiting (Bucket4j)~~ — **implemented in M5-B** (`api/src/main/java/com/fastwork/expense/auth/LoginRateLimiter.java`,
  in-memory single-instance buckets; Redis-backed storage stays out of scope).
- ~~Excel export (Apache POI)~~ — **implemented in M4** (`closing/ClosingExcelWriter.java`).
- **Error tracking / structured JSON logging** — spec §8 mentions it as optional; the API uses
  plain SLF4J/Logback console logging.
- **Off-box backup target** — `RCLONE_REMOTE` exists but no concrete remote is configured in the repo.
- **Domain / VPS provider** — still undecided (spec §12 "Masih terbuka"); `sslip.io` hostname is used
  as a placeholder.

## Secrets handling

`infra/.env` (gitignored) holds DB password, `AGE_RECIPIENT`, and optional `RCLONE_REMOTE`;
`infra/backups/backup.key` (gitignored) holds the age private key. Neither may be read into
`.agent/` memory or committed.
