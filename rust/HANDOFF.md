# Handoff

Last updated: 2026-12-04

## Where the port stands

- Branch: `java-to-rust`.
- `rust/api` implements the frozen 30-operation OpenAPI contract from `docs/openapi.json` plus
  `GET /api/v1/transactions/{id}` (extra, non-contract). Routes in `rust/api/src/lib.rs`.
- U0-U12 implemented in code: auth/me/session/CSRF, categories, transactions, budgets, today,
  summary, closings+XLSX export, backup/import, receipt scan, CLI, request-id/security/slow-log,
  OpenAPI+Swagger UI serving.
- Java reference in `api/` is untouched.

## 2026-12-04 delta

- Added missing docs/ops surface in Rust: `GET /v3/api-docs`, `GET /v3/api-docs/{*rest}`,
  `GET /swagger-ui.html`, `/swagger-ui`, `/swagger-ui/`, `/swagger-ui/{*rest}` serving frozen
  `docs/openapi.json` and bundled Swagger UI assets (`rust/api/src/swagger-ui/`).
- Added actuator subpath parity route: `GET /actuator/health/{*rest}` -> same health payload.
- Updated parity tests: `rust/api/tests/http_parity.rs` covers OpenAPI, Swagger UI, CSS asset,
  actuator liveness subpath. All Rust tests pass (47 unit + 9 parity).

## How to build

`cargo` is not on `PATH` on this machine. Use:

```
/c/Users/Asani/.cargo/bin/cargo.exe test
/c/Users/Asani/.cargo/bin/cargo.exe clippy -- -D warnings
/c/Users/Asani/.cargo/bin/cargo.exe fmt --check
```

Run from `rust/api`.

## Before running

The Rust app does not run Flyway. DB must have V1–V3 schema. Same env vars as Java
(`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_POOL_MAX`, `DB_POOL_MIN`,
`SERVER_PORT`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`, `CORS_ALLOWED_ORIGINS`).

## Remaining risks / follow-up

- Spring Session Java-serialized rows unreadable by Rust (ADR-006) — forced re-login at cutover.
- OpenAPI is frozen-served from `docs/openapi.json`; Rust does not generate it.
- Swagger UI assets are vendored under `rust/api/src/swagger-ui/`; update intentionally if needed.
- `rust/MAP.md` was stale before this pass; now reflects implemented units but cutover/deploy
  validation still needed in real env.

## Links

- `rust/MAP.md` — units and claims.
- `rust/DECISIONS.md` — ADRs, especially ADR-004, ADR-005, ADR-006.
- `docs/openapi.json` — frozen contract.
