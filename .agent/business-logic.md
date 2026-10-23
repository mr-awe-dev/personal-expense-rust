# Business Logic — personal-expense

Two sources are distinguished below: **Implemented** (verified in source) and **Specified**
(spec §10 / §5 — rules that the code does not enforce yet).

## Implemented rules

### Accounts and credentials
- Email is normalized with `trim().toLowerCase(Locale.ROOT)` (`UserService.normalizeEmail`);
  the column is `citext`, so lookups are case-insensitive too.
- Password minimum length is **12** (`UserService.MIN_PASSWORD_LENGTH`).
  Enforced in `createUser`, `changePassword`, `setPassword`; also by `@Size(min = 12)` on
  `ChangePasswordRequest.newPassword`.
- Password hashes use **Argon2id** (`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()`).
- Duplicate email → HTTP 409 `CONFLICT` ("Email sudah terdaftar").
- Only one role exists: `owner` (`UserRole.OWNER`; DB enum label `owner`).
- A user with `disabled_at` set cannot log in: `DisabledException` → 401 "Akun dinonaktifkan".
- `userId` is always taken from the security context, never from client input.

### Profile
- Default timezone is `Asia/Jakarta` (`users.timezone` default + `User.timezone` initializer).
- `PATCH /api/v1/me` accepts `timezone`, `dailyLimit`, `displayName`; a null body is a no-op that
  returns the current profile.
- Timezone is validated two ways: `@Pattern` on the record (IANA-like id) and
  `ZoneId.of(...)` in `UserService.validateTimezone` → 400 `INVALID_TIMEZONE` for unknown ids.
- `dailyLimit` must be `>= 0` and `<= 999999999999` (`@Min(0) @Max(999999999999)`); DB check
  `daily_limit >= 0`.
- Blank `displayName` is normalized to `null` (`UserService.updateProfile`).
- Changing the password requires the correct current password → 400 `INVALID_CREDENTIALS`.

### Session
- Session cookie `PET_SESSION`: HttpOnly, SameSite=Lax, Secure by default (`SESSION_COOKIE_SECURE=true`),
  path `/`, 30-day timeout, stored server-side in PostgreSQL (`SPRING_SESSION`).
- Session fixation protection changes the session id on login.
- Logout invalidates the session server-side; the old cookie then yields 401 on `/api/v1/me`.
- CSRF: the `XSRF-TOKEN` cookie (readable by JS) must be echoed in the `X-XSRF-TOKEN` header for
  every unsafe method. The server accepts the raw cookie value (custom
  `SpaCsrfTokenRequestHandler`), not Spring's XOR-masked token.

### Error contract
Uniform body `{ code, message, fieldErrors? }` (`ApiError`).

| Situation | HTTP | `code` |
|---|---|---|
| Not authenticated / bad credentials | 401 | `UNAUTHORIZED` |
| Access denied | 403 | `FORBIDDEN` |
| Bean-validation failure | 400 | `VALIDATION_ERROR` (+ `fieldErrors[]`) |
| Unreadable body / bad type / missing param | 400 | `MALFORMED_REQUEST` |
| Unknown endpoint | 404 | `NOT_FOUND` |
| Duplicate email | 409 | `CONFLICT` |
| Unknown timezone | 400 | `INVALID_TIMEZONE` |
| Short password | 400 | `WEAK_PASSWORD` |
| Wrong current password | 400 | `INVALID_CREDENTIALS` |
| Unhandled exception | 500 | `INTERNAL_ERROR` |

Messages are Indonesian. `server.error.include-message: never` prevents Spring from leaking raw
messages/stack traces.

### Client-side input rules
- `parseAmount` (`web/src/lib/parse-amount.ts`) accepts plain numbers, `25k`, `1,5jt`, `2JT`,
  `1.5m`, `25 000`; rejects anything else (`null`).
- `isValidAmount` requires `1 <= value <= 999_999_999_999` — the same ceiling as the DB check
  `amount > 0 and amount <= 999999999999`.
- Amounts are rounded to whole rupiah (`Math.round`).
- Money is formatted as `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' })` with
  zero fraction digits.

## Specified but not yet implemented (spec §10 and §5)

1. Net = Income − Expense; Difference positive = good.
2. Budget is optional; transactions are never blocked by budget.
3. Income must have a source; transaction type must match category type (composite FK).
4. "Running" views only include `closing_id is null`.
5. Closing, reopen, permanent delete and restore each run in one DB transaction.
6. Categories in use are archived, never deleted.
7. Every data query is scoped by `user_id`.
8. "Today" follows the user's profile timezone, not the server timezone.
9. Idempotent transaction upsert with client-generated UUIDv7 IDs
   (`INSERT … ON CONFLICT (id) DO UPDATE … WHERE user_id = :uid`) — **not implemented yet**;
   `UuidV7` exists but is only used server-side for user IDs.
10. Offline outbox for transactions and inline categories — **not implemented**.
11. Login rate limiting (Bucket4j, per IP + per email) with progressive delay — **not implemented**.
12. Percentage shares computed server-side with the largest-remainder method — **not implemented**.
13. Excel export from the server with streaming (`closing_YYYYMMDD-YYYYMMDD.xlsx`) — **not implemented**.

## Milestone map (spec §11)

- **M0 (current)**: repo, Compose, Flyway, security/session/CSRF, CLI user creation, OpenAPI client
  generation, layout/nav, PWA shell, VPS deploy via sslip.io → "bisa login dari HP".
- **M1**: categories + quick-add + transaction list (edit/delete/undo, idempotent upsert).
- **M2**: budgeting + "Hari Ini" page.
- **M3**: summary & dashboard with SQL aggregation.
- **M4**: closing + Excel export + reopen.
- **M5**: offline outbox, encrypted backup + restore drill, hardening (rate limit, CSP).
