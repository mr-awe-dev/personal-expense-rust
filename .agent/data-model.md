# Data Model — personal-expense

Source of truth: `api/src/main/resources/db/migration/V1__core_schema.sql`,
`V2__spring_session.sql` and `V3__password_resets.sql`. Hibernate runs with `ddl-auto=validate`, so
the SQL migration and the JPA entities must agree.

## PostgreSQL setup

- Extension `citext` (case-insensitive email).
- Enum types: `tx_type ('income','expense')`, `budget_period ('daily','monthly')`,
  `user_role ('owner')`.
- All timestamps are `timestamptz`; business dates are `date`; money is `bigint` (whole rupiah).
- All data tables carry `user_id uuid not null references users(id) on delete cascade`.

## Tables

### `users`
| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK; UUIDv7 generated in Java (`common/UuidV7`) |
| `email` | `citext` | `not null unique` |
| `password_hash` | `text` | Argon2id |
| `role` | `user_role` | default `'owner'` |
| `display_name` | `text` | nullable |
| `timezone` | `text` | `not null default 'Asia/Jakarta'` |
| `daily_limit` | `bigint` | `check (daily_limit >= 0)` |
| `disabled_at` | `timestamptz` | null = active |
| `created_at` / `updated_at` | `timestamptz` | `not null default now()` |

JPA: `api/src/main/java/com/fastwork/expense/user/User.java` — `@CreationTimestamp` / `@UpdateTimestamp`, `citext` column bound with
`@JdbcType(CitextJdbcType.class)`, `role` with `@JdbcType(PostgresEnumJdbcType.class)`.

### `categories`
Expense categories and income sources share one table.
`id uuid` PK, `user_id` FK cascade, `type tx_type`, `name text` (length 1–50),
`name_key text` (= `lower(trim(name))`), `archived boolean default false`, timestamps.
Uniqueness: `unique (user_id, type, name_key)` and `unique (id, type)` (the latter exists to support
the composite FK from `transactions`).

### `budgets`
`id uuid` PK, `user_id` FK cascade, `category_id uuid` FK → `categories(id)`, `period budget_period`,
`amount bigint` (`check >= 0`), `description text` (≤ 200, default `''`), timestamps.
`unique (user_id, category_id)` → one budget per category. Income categories have no budget
(enforced in the service layer, which does not exist yet).

### `closings`
`id uuid` PK, `user_id` FK cascade, `period_start date`, `period_end date`, `total_income bigint`,
`total_expense bigint`, `net bigint`, `tx_count integer`, `file_name text`, `closed_at timestamptz`.
`check (period_start <= period_end)`.
Used in M4: rows are created by `ClosingService.close` inside the same transaction that stamps
`transactions.closing_id`; **reopen sets `closing_id = null` and deletes the log row**, while
delete-data (`DELETE /closings/:id/data?confirm=HAPUS`) removes the attached transactions but keeps
the log (so its totals/export history stay meaningful).

### `transactions`
| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | PK — intended to be **client-generated** (UUIDv7) for idempotent upsert |
| `user_id` | `uuid` | FK cascade |
| `date` | `date` | business date |
| `type` | `tx_type` | income / expense |
| `category_id` | `uuid` | nullable; composite FK `(category_id, type) → categories (id, type)` |
| `description` | `text` | default `''`, ≤ 200 chars |
| `amount` | `bigint` | `check (amount > 0 and amount <= 999999999999)` |
| `closing_id` | `uuid` | FK → `closings(id)` `on delete set null`; null = running |
| `created_at` / `updated_at` | `timestamptz` | |

Extra check: `type = 'expense' or category_id is not null` → income always has a source.

Partial indexes (only running transactions, i.e. `closing_id is null`):
`tx_user_date (user_id, date desc, created_at desc, id)`,
`tx_user_type (user_id, type, date)`,
`tx_user_cat (user_id, category_id, date)`,
plus `tx_user_closing (user_id, closing_id)`.

### `SPRING_SESSION` / `SPRING_SESSION_ATTRIBUTES`
Spring Session JDBC tables copied verbatim from the Spring Session schema
(`V2__spring_session.sql`). The session store lives in the same database, so the database must never
be exposed publicly and backups must be encrypted.

### `password_resets` (V3, added 2026-10-26)
One-time password-recovery codes (`auth/PasswordReset.java`). Columns: `id` (UUIDv7, app-generated),
`user_id` → `users` cascade, `token_hash` (**SHA-256 hex of the raw code — the code itself is never
stored**), `expires_at` (30 min TTL), `used_at` (null = active), `created_at`. Indexes on `user_id`
and `expires_at`. Only the row consumed by a successful reset keeps `used_at`; all others for the
user are deleted. Entity has no `updated_at` (immutable except `used_at`).

## Mapping conventions (important, non-obvious)

- PostgreSQL reports `citext` and enum columns as `Types.OTHER`, and Hibernate maps `String` to
  `varchar`. `config/PostgresOpaqueTextJdbcType` therefore binds parameters with
  `PreparedStatement.setObject(pos, value, Types.OTHER)`; `CitextJdbcType` and
  `PostgresEnumJdbcType` extend it. Sending `varchar` instead would make `citext` comparisons
  case-sensitive and PostgreSQL would refuse enum casts.
- Java enums are UPPER_CASE, PostgreSQL labels are lower_case. `AttributeConverter`s bridge the two:
  `common/TxTypeConverter`, `user/UserRoleConverter`, `budget/BudgetPeriodConverter`
  (all `@Converter(autoApply = true)`).
- `budgets`, `categories`, `closings`, `transactions` have **no JPA entity yet** — only `User` does.

## Persistence conventions

- Flyway owns the schema; `spring.flyway.baseline-on-migrate=false`.
- JPA `open-in-view=false`; `default_batch_fetch_size=50`; JDBC time zone UTC.
- Hikari pool: `maximum-pool-size` = `DB_POOL_MAX` (default 10), `minimum-idle` = `DB_POOL_MIN` (2),
  connection timeout 10 s, pool name `pet-cp`.
- Transaction IDs are meant to be generated by the client so retries are idempotent; the server-side
  `UuidV7` helper is currently used for user IDs only.
