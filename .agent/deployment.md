# Deployment — personal-expense

Manual Docker Compose deployment on a VPS. There is **no** automated deploy job in CI.

## Stack (`infra/docker-compose.yml`)

| Service | Image / build | Ports | Notes |
|---|---|---|---|
| `db` | `postgres:17-alpine` | host-only: `127.0.0.1:${DB_EXPOSE_PORT:-5433}:5432` (added 2026-10-24 for local GUI tools like DBeaver; never `0.0.0.0` in a real VPS `infra/.env`) | volume `pgdata`; healthcheck `pg_isready`; DB must never be publicly reachable |
| `api` | built from `infra/docker/api.Dockerfile` | `expose 8080` (never published to host) | waits for `db` healthy; env `SPRING_PROFILES_ACTIVE` (compose default `dev`, override via `infra/.env` for prod), `DB_*`, `SERVER_PORT`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`, `CORS_ALLOWED_ORIGINS` |
| `caddy` | `caddy:2-alpine` | `80`, `443`, `443/udp` | mounts `infra/caddy/Caddyfile` and `../web/dist` → `/srv`; volumes `caddydata`, `caddyconfig` |
| `backup` | built from `infra/docker/backup.Dockerfile` | none | mounts `./backups`; env `AGE_RECIPIENT`, `RETENTION_DAYS`, `BACKUP_INTERVAL_SECONDS`, `RCLONE_REMOTE` |

All services share the `private` bridge network. Caddy is the only service exposed to the internet.

Required environment (compose fails without them): `DOMAIN`, `DB_PASSWORD`, `AGE_RECIPIENT`.
Template: `infra/.env.example` → copy to `infra/.env` (gitignored, never commit).

## API image (`infra/docker/api.Dockerfile`)

- Stage 1: `maven:3.9-eclipse-temurin-21`; dependency layer cached with `dependency:go-offline`;
  `mvn -B -ntp -DskipTests package`.
- Stage 2: `eclipse-temurin:21-jre-noble` (sejak 2026-10-27 — jammy hanya punya Tesseract 4.1.1;
  noble memberi **Tesseract 5.3.4**), non-root user `pet` (uid/gid 1001), app at `/app/app.jar`.
- Runtime env: `SPRING_PROFILES_ACTIVE=prod` (image default — Compose overrides it to `dev` via
  `SPRING_PROFILES_ACTIVE: ${SPRING_PROFILES_ACTIVE:-dev}` in `infra/docker-compose.yml`, added
  2026-10-31 so Swagger UI works behind Caddy; the compose env always wins over the Dockerfile
  `ENV`),
  `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=60 -XX:+ExitOnOutOfMemoryError -Djava.security.egd=file:/dev/./urandom`.
- Healthcheck: `curl -fsS http://127.0.0.1:8080/actuator/health` every 30 s (timeout 5 s,
  start period 40 s, 3 retries).
- The Spring Boot jar is built with layer support (`spring-boot-maven-plugin` `<layers>`).
- Logs: with `SPRING_PROFILES_ACTIVE=prod` the container prints **one JSON object per line**
  (D38 — see `api/src/main/resources/logback-spring.xml`); `docker compose logs api` is therefore
  machine-readable. Every API response carries `X-Request-Id` (echoed or generated) for correlating
  a user-visible failure with those lines. No file log rotation needed — the Docker log driver
  owns retention.

## Caddy (`infra/caddy/Caddyfile`)

- Global: `admin off`, `auto_https disable_redirects`, `email {$ACME_EMAIL:...}`.
- Site block keyed on `{$DOMAIN}`; logging to stdout at level `ERROR`.
- Compression: `encode zstd gzip` (brotli was removed from the standard Caddy image — see the file
  comment).
- `/api/*` → `reverse_proxy api:8080` with `header_up X-Forwarded-Proto {scheme}`
  (`server.forward-headers-strategy: framework` on the API side).
- `/actuator/*` → `reverse_proxy api:8080`.
- `/swagger-ui*` and `/v3/api-docs*` → `reverse_proxy api:8080` (added 2026-10-31; only works
  because the compose API runs the `dev` profile — in `prod` springdoc is disabled). Swagger UI:
  `{$DOMAIN}/swagger-ui.html`, spec: `{$DOMAIN}/v3/api-docs`.
- Immutable assets (`/assets/*`, `/sw.js`, `/workbox-*.js`, `/manifest.webmanifest`, `/favicon.svg`,
  `/icons/*`): `Cache-Control: public, max-age=31536000, immutable` + `X-Content-Type-Options: nosniff`.
- Everything else: `Cache-Control: no-cache`, `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, a strict CSP, and `try_files {path} /index.html` (SPA fallback).

## SnapDeploy web image (root `Dockerfile`, added 2026-10-30)

SnapDeploy builds the repository from its root. Without a root Dockerfile it generates one, but
that generated build ran `pnpm run build` before `web/package.json` reached the install layer:
`web/node_modules` was empty and `tsc` was missing
(`ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL @pet/web@0.0.1 build: tsc -b && vite build`). The committed
root `Dockerfile` fixes this:

- Build stage `node:22-alpine`: `corepack prepare pnpm@10.15.0`; copy `package.json`,
  `pnpm-lock.yaml`, `pnpm-workspace.yaml`, and **`web/package.json` before** `pnpm install
  --frozen-lockfile` (dev deps included for `tsc`); then copy `web/` and run
  `pnpm --filter @pet/web build`.
- Runtime `nginx:1.27-alpine`: listens on `$PORT` (default `80`, overridable by SnapDeploy);
  serves `/usr/share/nginx/html` from `web/dist`; SPA fallback to `index.html`; immutable caching
  for `/assets/*` and `/icons/*`; no-cache for `sw.js` and `manifest.webmanifest`.
- `infra/docker/web.nginx.conf.template` proxies `/api/*` and `/actuator/*` to `API_ORIGIN`
  (runtime env, default `http://127.0.0.1:8080`), sets `Host` to the API origin (so a PaaS edge
  routes to the API), and forwards `X-Forwarded-*` (an incoming `X-Forwarded-Proto: https` from
  the platform is preserved). Set `API_ORIGIN` to the reachable API origin
  (scheme + host + optional port, **no path**, for example `https://api.example.com`); keep it
  unset/empty only if the API is not deployed yet. The browser still sees one origin; if the API
  sets `CORS_ALLOWED_ORIGINS`, include the web origin. The proxy is preferred over setting
  `VITE_API_BASE_URL`, because session/CSRF cookies stay on the web origin.
- `VITE_API_BASE_URL` is declared as a build arg and forwarded to Vite (empty by default). If it is
  set to a different origin, the nginx CSP `connect-src 'self'` also needs widening.
- `.dockerignore` excludes local `node_modules`, `dist`, `api/target`, Playwright output, and
  `infra/.env*`/backups. It **keeps** `infra/docker/web.nginx.conf.template`.
- **Do not set a custom Start Command on the web container.** It is an nginx image, not Java; the
  Dockerfile declares `CMD ["nginx", "-g", "daemon off;"]`. A `java -jar target/*.jar` start
  command crashes with `java: not found`. Java/Spring Boot is a separate container (root directory
  `api/`), and the existing `infra/docker/api.Dockerfile` is Compose-specific (repo-root context).
- Local verification (2026-10-30): `docker build -t pet-web-snapdeploy-test .` passed; runtime
  checks `/` 200, `/transaksi` 200, `/favicon.svg` 200, `/api/v1/health` 200 through the proxy.
- SnapDeploy builds the pushed branch, not this working tree: commit `Dockerfile`,
  `.dockerignore`, and the nginx template together. Keep `package.json` and `pnpm-lock.yaml` in
  sync for `--frozen-lockfile`.

## SnapDeploy API container (`api/Dockerfile`, added 2026-10-30)

SnapDeploy's GitHub deploy builds **relative to the container's Root Directory**. A repo-root
deploy detects the pnpm `package.json` and asks for a Node start command; it does not enter `api/`
automatically. The API is therefore a **second SnapDeploy container**:

- Root Directory: `api`
- Dockerfile: `api/Dockerfile` (used as-is; do not set a custom Start Command)
- Port: `8080`, health check `/actuator/health`
- Build stage `maven:3.9-eclipse-temurin-21`; runtime `eclipse-temurin:21-jre-noble` with
  `curl`, Tesseract (`tesseract-ocr`, `-ind`, `-eng`), non-root user `pet`, jar at `/app/app.jar`
- Env required by `application.yml`: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`,
  `DB_POOL_MAX`, `DB_POOL_MIN`, `SERVER_PORT=8080`, `SESSION_COOKIE_SECURE=true`,
  `HSTS_ENABLED=true`, `CORS_ALLOWED_ORIGINS=`, `TESSERACT_BIN=tesseract`,
  `TESSERACT_LANGS=ind+eng`, and the `RATE_LIMIT_*` values. Use the Neon **direct** host (port
  5432, no `postgresql://`); do not put a connection string in `DB_HOST`.
- After the API is healthy, copy its public URL and set it as `API_ORIGIN` on the **web** container.
- Local validation (2026-10-30): `docker build -t pet-api-snapdeploy-test ./api` passed; container
  started with `--env-file api/.env` and `GET /actuator/health` returned 200 `{"status":"UP"}`.
- `infra/docker/api.Dockerfile` remains the Compose build (repo-root context); `api/Dockerfile` is
  the SnapDeploy/monorepo variant (context `api`). Keep the two in sync when changing Java/runtime
  dependencies.

## Cloudflare Pages frontend (Git integration, verified 2026-10-30)

Live: `https://personal-expense-4zg.pages.dev/` (Git integration — push `main` = deploy).
Backend live: `https://personal-expense-api-44835.containers.snapdeploy.app` (SnapDeploy API
container, `/actuator/health` = UP, CORS `allowedOriginPatterns` sudah mengizinkan origin Pages
termasuk subdomain preview `*.personal-expense-4zg.pages.dev` dengan `allowCredentials=true`).

- **Root directory di dashboard = `web`**, build command/output Vite default (`dist`).
- Koneksi FE→BE memakai **Pages Function reverse-proxy**: `web/functions/api/[[path]].ts`
  meneruskan semua request `/api/*` (method, headers berisi `Cookie`/`X-XSRF-TOKEN`, body
  streaming, `redirect: 'manual'`) ke backend. Origin URL default hardcode di situ; override lewat
  Pages env var `API_ORIGIN` bila backend pindah.
- `web/public/_routes.json` = `include: ["/api/*"]` supaya hanya rute API yang memanggil Function
  (request statis gratis, tidak kena kuota Functions). `_redirects` SPA fallback tetap berlaku
  untuk rute non-API — Cloudflare: `_redirects` TIDAK diterapkan pada rute yang dilayani Functions.
- **Jangan set `VITE_API_BASE_URL` ke URL backend lintas-origin**: session cookie `PET_SESSION` +
  CSRF `XSRF-TOKEN` adalah `SameSite=Lax`, tidak dikirim browser pada fetch cross-site
  `pages.dev` → `snapdeploy.app`, sehingga login tidak akan persist. Lewat proxy, browser
  menganggap semua request same-origin → cookie first-party jalan normal, CORS di sisi browser
  tidak relevan, dan CSP `connect-src 'self'` di `web/public/_headers` cukup.
- `web/tsconfig.app.json` `include` = `["src", "functions"]` agar file Function ikut
  typecheck+lint (lint memakai `parserOptions.project` tsconfig.app).
- Validasi 2026-10-30: `typecheck`, `lint`, `test` 46/46, `build:check` 134,3 kB; drill node
  replikasi logika proxy ke backend live → `GET /api/v1/health` 200 `{"status":"UP"}`,
  `GET /api/v1/me` tanpa cookie 401 JSON (error body ter-forward utuh).
- Jika deploy pernah dipindah ke metode lain: drag&drop TIDAK mendukung folder `functions`
  (pakai `_worker.js` di output dir sebagai gantinya); direct-upload wrangler memindai `functions/`
  relatif direktori kerja perintah.

## TLS / domain

No real domain yet (spec §12). The placeholder is an `sslip.io` hostname (e.g.
`127.0.0.1.sslip.io`) so Let's Encrypt certificates still work. Switching to a real domain later
means changing `DOMAIN` and the Caddyfile (origin cookie follows automatically).

## Deployment procedure (manual)

1. Build the SPA: `pnpm --filter @pet/web build` → produces `web/dist` (must exist on the host
   because Caddy mounts `../web/dist` read-only).
2. Provision a host (≥ 2 GB RAM per spec §9) with Docker + Compose.
3. Create `infra/.env` from `infra/.env.example`; fill in `DOMAIN`, `DB_PASSWORD`, `AGE_RECIPIENT`
   (generate the age key with `age-keygen -o backup.key`; keep the private key out of the repo —
   `infra/backups/` is gitignored).
4. `docker compose -f infra/docker-compose.yml up -d --build`.
   **After any backend milestone, rebuild the `api` image explicitly**
   (`cd infra && docker compose build api && docker compose up -d api`) — a running container keeps
   its old jar across `up -d` unless the image changes; this bit the local stack on 2026-10-25
   (all M1–M5 endpoints 404'd from a stale M0-only image). See `known-issues.md`.
5. Create the first user:
   `docker compose -f infra/docker-compose.yml run --rm api --spring.profiles.active=cli create-user <email> [--password <min. 12 chars>]`
   (or set `PET_INITIAL_PASSWORD` instead of `--password`; non-interactive runs need one of the two).
   CLI commands: `create-user`, `reset-password` (direct, needs console/env password),
   `issue-reset-code <email>` (prints the 30-min one-time code for the web `/reset-password` page)
   and `list-users`. First command to run after deploying the reset feature: Flyway `V3__password_resets.sql`
   migrates automatically at api startup.
6. Verify: `curl -fsS https://$DOMAIN/api/v1/health` and open the site in a browser.

The `cli` profile exits the process after the command, so it must be run against a running
database; in Compose the `api` service already has `DB_*` configured. **Use `run`, not `exec`:**
the CLI boots a second JVM inside the same container, and against a running `api` container it
fails with "Port 8080 was already in use" (`exec` shares the running container). `docker compose
run` starts a fresh container on the same `private` network — verified on 2026-10-24 while running
the Playwright e2e drill with a disposable user.

## Backup & restore

- `backup` service runs `backup-loop.sh` → `backup.sh` every `BACKUP_INTERVAL_SECONDS` (default
  86400): `pg_dump --format=custom` → `age --encrypt --recipient $AGE_RECIPIENT` → delete the
  plaintext → optional `rclone copy` to `RCLONE_REMOTE` → prune `pg-*.dump.age` older than
  `RETENTION_DAYS` (default 14).
- Restore (`infra/scripts/restore.sh`) requires the file name, `RESTORE_DB` (target DB), and the
  private key at `${AGE_IDENTITY_FILE:-/backups/backup.key}`. It refuses to restore into the live
  database unless `ALLOW_DESTRUCTIVE_RESTORE=1`.
- Restores are meant to be rehearsed into a throwaway database (spec §5.8 requires periodic
  restore drills).

## Local development

- API: `cd api && ./mvnw spring-boot:run` (needs a reachable PostgreSQL; the `dev` profile turns
  HSTS off and enables DEBUG logging). The `openapi` profile needs no database.
- Web: `pnpm dev` → Vite dev server on `http://localhost:5173`, proxying `/api` to
  `PET_API_TARGET` (default `http://localhost:8080`).
- Compose brings up db + api + caddy (+ backup) for a closer-to-production local stack.

### Accessing the local stack from a phone (same Wi-Fi) — set up 2026-10-27, IP re-synced 2026-10-28
`localhost` on a phone = the phone itself → "connection refused" (this was the user's actual issue).
To open the app from a phone use the PC LAN IP (currently `http://192.168.1.19`; the PC had
`192.168.1.6` when first set up — DHCP moved it, and a stale `DOMAIN` shows as **HTTP 200 with an
EMPTY body**, not an error) — requires:
1. `infra/.env`: `DOMAIN=http://localhost, http://192.168.1.19` (Caddy site addresses are
   comma-separated **with a space** — without the space Caddy crash-loops: "Site addresses cannot
   contain a comma"); `SESSION_COOKIE_SECURE=false` (Secure cookies are not sent over plain http to
   a LAN IP; localhost is exempt as a trustworthy origin).
2. Windows Defender Firewall inbound rule for TCP 80 (needs admin):
   `netsh advfirewall firewall add rule name="personal-expense-http-80" dir=in action=allow protocol=TCP localport=80`
3. `docker compose up -d caddy api` after editing `.env`.
Verified 2026-10-28: `http://192.168.1.19/` serves the SPA (1237-char body), `/api/v1/health` 200,
`/api/v1/me` 401 + `XSRF-TOKEN` issued via the LAN host (login + `/me` 200 with the session cookie
was proven on 2026-10-27 on the identical config). **Before real (sslip.io) deployment, revert
`SESSION_COOKIE_SECURE=true`** and set `DOMAIN` back to the public name. Backup of the pre-change
env exists at `infra/.env.bak-phone` (gitignored). Consider a DHCP reservation for the PC so the
phone URL stops changing.
