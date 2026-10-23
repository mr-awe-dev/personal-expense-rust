# API Reference — personal-expense

Base path `/api/v1`. JSON in / JSON out. The live contract is `docs/openapi.json` (generated);
this page documents the currently implemented subset.

## Endpoints (implemented)

| Method | Path | Auth | Request | Success | Source |
|---|---|---|---|---|---|
| `POST` | `/api/v1/auth/login` | public | `LoginRequest` | 200 `LoginResponse` | `auth/AuthController.java:37` |
| `POST` | `/api/v1/auth/logout` | public* | – | 200 (empty) | `auth/AuthController.java:46` |
| `POST` | `/api/v1/auth/change-password` | session | `ChangePasswordRequest` | 204 | `auth/AuthController.java:52` |
| `GET` | `/api/v1/me` | session | – | 200 `Me` | `user/UserController.java:26` |
| `PATCH` | `/api/v1/me` | session | `UpdateMeRequest` (body optional) | 200 `Me` | `user/UserController.java:31` |
| `GET` | `/api/v1/health` | public | – | 200 `{"status":"UP"}` | `ops/OpsController.java:17` |

\* `/auth/logout` is not in the `permitAll` list, so it requires a session in practice; an
unauthenticated call returns 401.

Additional public endpoints (not under `/api/v1`): `/actuator/health`, `/v3/api-docs`,
`/swagger-ui.html` — see `SecurityConfig.filterChain` (`api/src/main/java/com/fastwork/expense/config/SecurityConfig.java:122-135`).
In the `prod` profile springdoc is disabled entirely (`application-prod.yml`).

## Schemas

```
LoginRequest      { email: string (≤254, not blank), password: string (≤200, not blank) }
LoginResponse     { user: Me }
Me                { id: uuid, email, displayName?, timezone, dailyLimit?, role: "OWNER", createdAt? }
UpdateMeRequest   { timezone?: string (≤64, IANA pattern), dailyLimit?: long (0..999999999999),
                    displayName?: string (≤80) }
ChangePasswordRequest { currentPassword: string (not blank, ≤200),
                         newPassword: string (not blank, 12..200) }
```

`Me.role` is serialized as the Java enum name `OWNER` (uppercase) even though the DB label is
`owner`.

## Authentication & CSRF

- Cookie session `PET_SESSION` (HttpOnly, SameSite=Lax, Secure by default, 30-day timeout).
- CSRF cookie `XSRF-TOKEN` (not HttpOnly). Unsafe methods must send the **raw** cookie value in the
  header `X-XSRF-TOKEN` — see `config/SpaCsrfTokenRequestHandler`.
- `GET`/`HEAD`/`OPTIONS`/`TRACE` do not need the CSRF header (client side:
  `web/src/api/mutator.ts` `SAFE_METHODS`).
- Missing/expired session → 401 `{"code":"UNAUTHORIZED","message":"Tidak terautentikasi"}`.
- Forbidden → 403 `{"code":"FORBIDDEN","message":"Akses ditolak"}`.

## Error format

```json
{ "code": "VALIDATION_ERROR", "message": "Data tidak valid",
  "fieldErrors": [ { "field": "email", "message": "..." } ] }
```

`fieldErrors` is omitted when empty (Jackson `default-property-inclusion: non_null`).
Codes in use: `UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `MALFORMED_REQUEST`, `NOT_FOUND`,
`CONFLICT`, `UNPROCESSABLE_ENTITY`, `INVALID_TIMEZONE`, `INVALID_EMAIL`, `WEAK_PASSWORD`,
`INVALID_CREDENTIALS`, `INTERNAL_ERROR`, plus the HTTP status name for
`ErrorResponseException`/`ResponseStatusException`.

Handler: `api/src/main/java/com/fastwork/expense/common/GlobalExceptionHandler.java`.

## Contract generation & drift protection

- Regenerate the contract: `mvn verify` inside `api/` (test `contract/OpenApiExportTest`, Spring
  profile `openapi`) → writes `docs/openapi.json` (the `servers` block is stripped for determinism).
- Regenerate the web client: `pnpm --filter @pet/web api:generate` (Orval, reads
  `../docs/openapi.json`) → writes `web/src/api/generated/`.
- CI fails if either output changes (`.github/workflows/ci.yml`, jobs `api` and `contract`). The
  `api` job runs `cd api && mvn -B -ntp verify` from the root (fixed 2026-10-23); `OpenApiExportTest`
  writes `../docs/openapi.json` relative to the `api/` module, so the drift check from the
  repository root compares the right file.
- Verified during onboarding: `api:generate` reproduced the committed client byte-for-byte (no drift).

## Specified but not yet implemented (spec §7)

`/categories*`, `/budgets*`, `/transactions*`, `/today`, `/summary*`, `/closings*`,
`/export/backup.json`, `/import`. These are absent from `docs/openapi.json` and from the code —
do not document them as available.

## Client consumption

- Generated functions: `web/src/api/generated/pet.ts` (`login`, `logout`, `changePassword`, `me`,
  `updateMe`, `health`, plus `use*` hooks and `get*QueryKey` helpers).
- All requests go through `petMutator` (`web/src/api/mutator.ts`), which adds the CSRF header,
  sends cookies, and converts failures to `ApiError` (with `status`, `code`, `fieldErrors`) or
  `NetworkError`.
- `API_BASE_URL` = `VITE_API_BASE_URL` or `''` (same-origin). In dev, Vite proxies `/api` to
  `PET_API_TARGET` (default `http://localhost:8080`).
