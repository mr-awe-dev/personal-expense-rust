use std::time::Duration;

use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;

use crate::config::DbConfig;

/// Tabel yang harus ada setelah migrasi SQLx.
const REQUIRED_TABLES: [&str; 7] = [
    "users",
    "categories",
    "transactions",
    "budgets",
    "closings",
    "password_resets",
    "SPRING_SESSION",
];

/// Buat pool koneksi PostgreSQL sesuai konfigurasi Hikari-equivalent.
pub async fn connect(config: &DbConfig) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(config.pool_max)
        .min_connections(config.pool_min)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&config.database_url())
        .await
}

/// Jalankan migrasi SQLx (V1-V3, idempotent via _sqlx_migrations) lalu verifikasi tabel wajib.
pub async fn ensure_schema(pool: &PgPool) -> Result<(), String> {
    sqlx::migrate!("./migrations")
        .run(pool)
        .await
        .map_err(|err| format!("gagal menjalankan migrasi database: {err}"))?;
    let mut missing: Vec<&str> = Vec::new();
    for table in REQUIRED_TABLES {
        let found: bool = sqlx::query_scalar(
            "SELECT EXISTS (
               SELECT 1 FROM information_schema.tables
               WHERE table_schema = 'public' AND lower(table_name) = lower($1)
             )",
        )
        .bind(table)
        .fetch_one(pool)
        .await
        .map_err(|err| format!("gagal memeriksa skema database: {err}"))?;
        if !found {
            missing.push(table);
        }
    }

    if missing.is_empty() {
        Ok(())
    } else {
        Err(format!(
            "skema database belum lengkap; tabel tidak ditemukan: {}.",
            missing.join(", ")
        ))
    }
}

/// Insert a new password‑reset row.
#[allow(dead_code)]
pub async fn issue_reset(
    pool: &PgPool,
    user_id: uuid::Uuid,
    token_hash: String,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        r#"INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at, used_at)
           VALUES (gen_random_uuid(), $1, $2, NOW() + INTERVAL '24 hours', NOW(), NULL)"#,
    )
    .bind(user_id)
    .bind(token_hash)
    .execute(pool)
    .await
    .map(|_| ())
}

/// Find an unused, non‑expired row for the given user and token hash.
#[allow(dead_code)]
pub async fn find_by_user_and_hash(
    pool: &PgPool,
    user_id: uuid::Uuid,
    token_hash: &str,
) -> Result<Option<uuid::Uuid>, sqlx::Error> {
    let row: Option<uuid::Uuid> = sqlx::query_scalar(
        r#"SELECT id FROM password_resets
           WHERE user_id = $1
             AND token_hash = $2
             AND used_at IS NULL
             AND expires_at > NOW()"#,
    )
    .bind(user_id)
    .bind(token_hash)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

/// Mark a reset row as used.
#[allow(dead_code)]
pub async fn mark_reset_used(pool: &PgPool, id: uuid::Uuid) -> Result<(), sqlx::Error> {
    sqlx::query(r#"UPDATE password_resets SET used_at = NOW() WHERE id = $1"#)
        .bind(id)
        .execute(pool)
        .await
        .map(|_| ())
}
