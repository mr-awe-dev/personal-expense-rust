# Port map — Java API to Rust

Goal: a standalone Rust HTTP service in `rust/api` that is wire-compatible with the existing
Spring Boot API in `api/`, feature for feature. The Java app stays in place as the reference until
the user approves cutover.

Sources of truth:
- `rust/DECISIONS.md` — accepted ADRs.
- `rust/GLOSSARY.md` — domain terms and their Rust names.
- `rust/RULES.md` — behavior the user has corrected.
- `rust/HANDOFF.md` — where the last session stopped.
- `docs/openapi.json` — live HTTP contract.

A session claims one unit below before editing it, and marks it `done` only after `cargo test`,
`cargo clippy -- -D warnings` and `cargo fmt --check` pass for `rust/api`.

## Units

| ID | Unit | State |
|---|---|---|
| U0 | Scaffold: config, error envelope, DB pool, health, middleware | done 2026-12-04 |
| U1 | Auth + me: login, logout, change/reset password, GET/PATCH `/me`, session, CSRF | done 2026-12-04 |
| U2 | Categories CRUD | done 2026-12-04 |
| U3 | Transactions: keyset list, totals, upsert, delete/undo | done 2026-12-04 |
| U4 | Budgets: upsert/delete/list | done 2026-12-04 |
| U5 | Today status and per-category daily budgets | done 2026-12-04 |
| U6 | Summary + summary table (SQL aggregation) | done 2026-12-04 |
| U7 | Closing preview/close/reopen + Excel export | done 2026-12-04 |
| U8 | Backup export/import (JSON v1) | done 2026-12-04 |
| U9 | Receipt scan (upload, preprocess, Tesseract, parser) | done 2026-12-04 |
| U10 | CLI: create-user, reset-password, issue-reset-code, list-users | done 2026-12-04 |
| U11 | Observability: request id, JSON logs, user MDC, slow-op logs | done 2026-12-04 |
| U12 | Deployment/docs surface: OpenAPI+Swagger routes, Dockerfile, Compose wiring notes | done 2026-12-04 |

## Open questions

- Spring Session rows store Java-serialized `SecurityContext`. Rust cannot decode them; ADR-006
  accepts forced re-login at cutover. Confirm before production cutover.
- Receipt OCR needs the Tesseract binary in the Rust image. Image base and package set are decided
  in U9, not now.
- Whether `docs/openapi.json` is regenerated from Rust or kept as the frozen Java contract until
  cutover. ADR-007 keeps the frozen contract for now.

## Out of scope

- Changes to the Flyway schema (ADR-004).
- The web client (`web/`) and its generated Orval client.
- The unrelated `rust/lib-rs` crate (TS library port, not part of this port).
- Multi-instance rate limiting; Java is in-memory per instance too (ADR-009).
