# Glossary — Java API to Rust

One term per row. The Rust column is the name the port uses.

| Term | Meaning | Rust |
|---|---|---|
| Pengguna | A user account, row in `users` | `user::User` |
| Peran | User role, currently only `owner` | `user::UserRole` |
| Kategori | Expense category or income source, row in `categories` | `category::Category` |
| Transaksi | A dated income or expense entry | `transaction::Transaction` |
| Jenis transaksi | `income` or `expense` | `common::TxType` |
| Budget | A daily or monthly limit for one expense category | `budget::Budget` |
| Periode budget | `daily` or `monthly` | `budget::BudgetPeriod` |
| Hari ini | Today status: spent, daily limit, per-category budgets | `today::TodayResponse` |
| Status hari ini | `AMAN`, `WASPADA`, `MELEBIHI` | `today::TodayStatus` |
| Ringkasan | Summary KPIs, shares, budget-vs-actual, trend | `summary::SummaryResponse` |
| Tutup periode | Close a date range, archive its transactions, write Excel | `closing::ClosingService` |
| Arsip | Excel sheet name for a closed period | `closing::excel` |
| Backup | JSON export of profile, categories, transactions, budgets, closings | `export::BackupFile` |
| Impor | Restore a backup JSON | `export::ImportService` |
| Scan struk | Receipt photo to parsed total/date | `receipt::ReceiptScanService` |
| Kode pemulihan | One-time password reset code, SHA-256 stored | `auth::PasswordReset` |
| Sesi | Login session, `SPRING_SESSION` row | `auth::Session` |
| CSRF | `XSRF-TOKEN` cookie and `X-XSRF-TOKEN` header, raw value | `security::Csrf` |
| Rate limit | Login/reset attempt policy | `auth::LoginRateLimiter` |
| Envelope galat | `{code, message, fieldErrors}` JSON | `error::ApiError` |
| Zona waktu | IANA timezone, default `Asia/Jakarta` | `chrono_tz::Tz` |
| Batas harian | User daily limit in rupiah | `user::User::daily_limit` |
| Uang | Rupiah, stored as `bigint`, never float | `i64` |
| Waktu | UTC timestamps in DB | `chrono::DateTime<Utc>` |
