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
| `GET` | `/api/v1/categories` | session | `type` (`EXPENSE\|INCOME`), `includeArchived` (bool, default false) | 200 `Category[]` (sorted createdAt then id asc) | `category/CategoryController.java:39` |
| `POST` | `/api/v1/categories` | session | `CreateCategoryRequest` | 201 `Category` | `category/CategoryController.java:51` |
| `PATCH` | `/api/v1/categories/{id}` | session | `UpdateCategoryRequest` (body optional) | 200 `Category` | `category/CategoryController.java:60` |
| `DELETE` | `/api/v1/categories/{id}` | session | – | 204; 409 when used by transactions | `category/CategoryController.java:73` |
| `GET` | `/api/v1/transactions` | session | `from`, `to` (ISO date), `type`, `categoryId`, `q` (ILIKE escape), `sort` (`DATE_DESC` default, `DATE_ASC`, `AMOUNT_*`, `CATEGORY_*`), `cursor` (opaque Base64url), `limit` (1–200, default 50) | 200 `TransactionPage` (keyset; totals always reflect the filter without the cursor) | `transaction/TransactionController.java:39` |
| `PUT` | `/api/v1/transactions/{id}` | session | `UpsertTransactionRequest` (idempotent, id may be client-generated) | 200 `Transaction` | `transaction/TransactionController.java:57` |
| `PATCH` | `/api/v1/transactions/{id}` | session | `UpdateTransactionRequest` (partial) | 200 `Transaction` | `transaction/TransactionController.java:66` |
| `DELETE` | `/api/v1/transactions/{id}` | session | – | 204; undo = PUT the same id again | `transaction/TransactionController.java:74` |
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
Category          { id: uuid, type: "EXPENSE"|"INCOME", name (1–50), archived: bool, createdAt { id, userId ... } }
CreateCategoryRequest { type: "EXPENSE"|"INCOME" (required), name: string (not blank, ≤50) }
UpdateCategoryRequest { name?: string (≤50), archived?: boolean }
Transaction       { id: uuid, date: yyyy-MM-dd, type, categoryId?, categoryName? (denormalized name),
                    description? (≤200), amount (1..999999999999), createdAt, updatedAt }
UpsertTransactionRequest { date, type, categoryId?, description?, amount (1..999999999999) }
UpdateTransactionRequest { date?, type?, categoryId?, description?, amount? }
TransactionPage   { items: Transaction[], nextCursor? ( Base64url "…|…|id" ), totals }
TransactionTotals { income, expense, net }   # net = income − expense
```

`Me.role` is serialized as the Java enum name `OWNER` (uppercase) even though the DB label is
`owner`. The same applies to `Category.type` and `Transaction.type` (`EXPENSE`/`INCOME`).

## Category semantics

- Uniqueness per user per type case-insensitive on `trim().lowercase()` (`name_key` column).
- A duplicate name → 409 `CONFLICT` (`"Kategori \"x\" sudah ada"` / `"Sumber pemasukan \"x\""`).
- `DELETE` is rejected with 409 while the category is referenced by a transaction
  (`TransactionRepository.existsByCategoryIdAndUserId`).
- Archived categories remain in history and stay in lists only when `includeArchived=true`.

## Transaction semantics

- `PUT` upsert is a native SQL `INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid` that
  `RETURNING id`; an empty result → 404, so foreign rows are never touched and re-sending the same
  payload is a no-op (retry/undo-safe).
- Income requires a source: `categoryId == null && type==INCOME` → 422 `UNPROCESSABLE_ENTITY`.
- Category for a new/changed transaction must exist & be owned (404), not archived (422) and have a
  matching type (422).
- Invalid cursor → 400 `INVALID_CURSOR`.
- The expenses without category is allowed (spec FR-QA-04).
- Keyset pagination compared as a tuple: `DATE_DESC` uses `(date, created_at, id) < (:k…)` etc.;
  cursors are Base64url-encoded `"-joined|"` parts.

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
`CONFLICT`, `UNPROCESSABLE_ENTITY`, `INVALID_CURSOR`, `INVALID_TIMEZONE`, `INVALID_EMAIL`,
`WEAK_PASSWORD`, `INVALID_CREDENTIALS`, `INTERNAL_ERROR`, plus the HTTP status name for
`ErrorResponseException`/`ResponseStatusException`.

Handler: `api/src/main/java/com/fastwork/expense/common/GlobalExceptionHandler.java`.

## Contract generation & drift protection

- Regenerate the contract: `mvn verify` inside `api/` (test `contract/OpenApiExportTest`, Spring
  profile `openapi`) → writes `docs/openapi.json` (the `servers` block is stripped for determinism).
- Regenerate the web client: `pnpm --filter @pet/web api:generate` (Orval, reads
  `../docs/openapi.json`) → writes `web/src/api/generated/`.
- Regenerated on 2026-10-23 together with the M1 endpoints; the client now exposes
  `list/create/update1/delete1` (categories), `list1/upsert/update/_delete` (transactions).

## Specified but not yet implemented (spec §7)

`/budgets*`, `/today`, `/summary*`, `/closings*`, `/export/backup.json`, `/import`. These are absent
from `docs/openapi.json` and from the code — do not document them as available.

## Client consumption

- Generated functions: `web/src/api/generated/pet.ts` (`login`, `logout`, `changePassword`, `me`,
  `updateMe`, `health`, `list/create/update1/delete1` for categories, `list1/upsert/update/_delete`
  for transactions, plus `use*` hooks and `get*QueryKey` helpers).
- All requests go through `petMutator` (`web/src/api/mutator.ts`), which adds the CSRF header,
  sends cookies, and converts failures to `ApiError` (with `status`, `code`, `fieldErrors`) or
  `NetworkError`.
- Mutations are always wrapped in arrow functions so the optional second `RequestInit` parameter of
  the generated functions is not misread as a `MutationFunctionContext` argument.
- `API_BASE_URL` = `VITE_API_BASE_URL` or `''` (same-origin). In dev, Vite proxies `/api` to
  `PET_API_TARGET` (default `http://localhost:8080`).
