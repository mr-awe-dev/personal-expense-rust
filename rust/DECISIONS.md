# Decisions — Java API to Rust

Short ADRs, numbered in order, never renumbered. A changed decision gets a new ADR that supersedes
the old one.

## ADR-001: Full parity, phased

Status: accepted (2026-12-02)

Context: the Rust service must replace the Spring Boot API without changing the web client or the
database. A big-bang rewrite cannot be validated.

Decision: port every feature in phases (auth, categories, transactions, budgets, today, summary,
closing/Excel, backup/import, receipt OCR, CLI, observability), validating each phase before the
next.

Consequences: the Java app remains runnable as reference. Some features land later than others.
No feature is silently dropped.

## ADR-002: Side-by-side in `rust/api`

Status: accepted (2026-12-02)

Context: the user wants the original kept as reference and an easy rollback.

Decision: the Rust service lives in `rust/api`. `api/` is not modified or deleted during the port.

Consequences: both apps can run against the same schema on different ports. Cutover is a deployment
choice, not a code move.

## ADR-003: axum + tokio + sqlx

Status: accepted (2026-12-02)

Context: the Java app is an HTTP server with blocking JDBC, JSON, multipart uploads, static
security headers, and SQL that is already written for PostgreSQL.

Decision: axum 0.8 on tokio, sqlx 0.8 with the Postgres driver and compile-time-free `query` calls,
tower-http for tracing/compression/CORS/security headers.

Consequences: no ORM. Native SQL from the Java services is translated to `sqlx` queries. All
queries are runtime-checked; integration tests with a real Postgres are required.

## ADR-004: Reuse the Flyway schema and migrations

Status: accepted (2026-12-02)

Context: `api/src/main/resources/db/migration/V1..V3` defines the schema. Changing it would break
the Java reference and the web client.

Decision: the Rust service uses the same schema and does not ship its own migrations. At startup it
verifies that the expected tables exist (`users`, `categories`, `transactions`, `budgets`,
`closings`, `password_resets`, `SPRING_SESSION`) and fails fast if not. Migrations stay owned by
Flyway (Java or CLI).

Consequences: the Rust app cannot bootstrap an empty database by itself. Deployment must run the
Java app or Flyway first. This is documented in `HANDOFF.md` and the Docker notes.

## ADR-005: Wire-compatible auth

Status: accepted (2026-12-02)

Context: the web client already sends cookies and CSRF headers. Changing them would require a web
change.

Decision: keep the cookie name `PET_SESSION`, the session table `SPRING_SESSION`, the CSRF cookie
`XSRF-TOKEN` and header `X-XSRF-TOKEN` with the raw token value, Argon2id password hashes, 30-day
sliding sessions, `SameSite=Lax`, and `Secure` controlled by `SESSION_COOKIE_SECURE`.

Consequences: existing clients work unchanged. Password hashes stay compatible. Session storage
compatibility is limited by ADR-006.

## ADR-006: Rust writes its own session rows; Java sessions do not survive cutover

Status: accepted (2026-12-02)

Context: Spring Session JDBC stores `SPRING_SESSION_ATTRIBUTES.ATTRIBUTE_BYTES` as Java-serialized
`SecurityContext`/`PetPrincipal`. Decoding Java serialization in Rust is unsafe and brittle.

Decision: the Rust service reads and writes `SPRING_SESSION` rows but stores only its own session
payload in `ATTRIBUTE_BYTES` (JSON, base64). It ignores rows it cannot decode. At cutover, users
log in once more.

Consequences: no Java-serialization dependency. Old sessions are invalid for the Rust service.
The table and cookie names stay the same, so the browser keeps sending its cookie; the service
treats an undecodable row as anonymous.

## ADR-007: Keep the OpenAPI contract and environment variable names

Status: accepted (2026-12-02)

Context: `docs/openapi.json` drives the web client through Orval, and deployment supplies a fixed
set of environment variables.

Decision: `docs/openapi.json` stays the frozen contract during the port. The Rust service reads the
same variable names (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_POOL_MAX`,
`DB_POOL_MIN`, `SERVER_PORT`, `SESSION_COOKIE_SECURE`, `HSTS_ENABLED`, `CORS_ALLOWED_ORIGINS`,
`TESSERACT_BIN`, `TESSERACT_LANGS`, `RATE_LIMIT_*`). Regenerating OpenAPI from Rust is a later,
separate decision.

Consequences: contract drift is detected by comparing routes and payloads against the frozen file.
Deployment manifests keep working.

## ADR-008: Error envelope parity

Status: accepted (2026-12-02)

Context: the web client parses `{ "code", "message", "fieldErrors" }` and relies on specific codes
such as `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `UNAUTHORIZED`,
`INVALID_CREDENTIALS`, `WEAK_PASSWORD`, `INVALID_IMAGE`.

Decision: every error response uses the same JSON envelope and the same codes and Indonesian
messages as `GlobalExceptionHandler`. `Retry-After` is set for `RATE_LIMITED`.

Consequences: the web client needs no change. New Rust-only errors must reuse an existing code or
be added to the contract deliberately.

## ADR-009: In-memory rate limiter with the same policy

Status: accepted (2026-12-02)

Context: the Java limiter is per-instance, with an IP bucket (20/min), an email bucket (5 per
15 min) and a progressive delay (500 ms doubling to 8000 ms), reset on success.

Decision: implement the same policy in Rust with in-memory state. Keep it per-instance.

Consequences: same behavior and same limitation. Multi-instance limiting remains out of scope.

## ADR-010: Standalone Rust service, no proxy fallback

Status: accepted (2026-12-02)

Context: the rust-anything whole-app flow can put a Rust front door in front of the original. Here
the user chose side-by-side deployment instead.

Decision: `rust/api` is a standalone service. It does not proxy to the Java app. Unported features
are simply absent until their unit lands; the Java app stays available on its own port.

Consequences: no mixed-runtime request path. Validation is per unit against the frozen contract.
