use std::io::{self, IsTerminal, Write};

use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::auth::{hash_password, validate_password};
use crate::config::Config;

const ENV_PASSWORD: &str = "PET_INITIAL_PASSWORD";

pub fn cli_command_from_env() -> Option<Vec<String>> {
    let args: Vec<String> = std::env::args().collect();
    let cmd = command_args(&args);
    if cmd.is_empty() {
        return None;
    }
    match cmd[0].as_str() {
        "create-user" | "reset-password" | "issue-reset-code" | "list-users" => Some(cmd),
        _ => None,
    }
}

pub async fn run(config: &Config, pool: &PgPool, argv: Vec<String>) -> i32 {
    let _ = config;
    if argv.is_empty() {
        usage();
        return 1;
    }
    let result = match argv[0].as_str() {
        "create-user" => create_user(pool, &argv[1..]).await,
        "reset-password" => reset_password(pool, &argv[1..]).await,
        "issue-reset-code" => issue_reset_code(pool, &argv[1..]).await,
        "list-users" => list_users(pool).await,
        other => {
            tracing::error!("Perintah tidak dikenal: {}", other);
            usage();
            Err(CliError::Exit(1))
        }
    };
    match result {
        Ok(code) => code,
        Err(CliError::Exit(code)) => code,
        Err(CliError::Message(msg)) => {
            tracing::error!("Gagal: {}", msg);
            1
        }
    }
}

#[derive(Debug)]
enum CliError {
    Exit(i32),
    Message(String),
}

impl From<sqlx::Error> for CliError {
    fn from(value: sqlx::Error) -> Self {
        Self::Message(value.to_string())
    }
}

impl From<crate::error::AppError> for CliError {
    fn from(value: crate::error::AppError) -> Self {
        Self::Message(value.message)
    }
}

fn command_args(source_args: &[String]) -> Vec<String> {
    let mut start = 0usize;
    let mut saw_jar = false;
    for (i, arg) in source_args.iter().enumerate() {
        if arg.ends_with(".jar") {
            start = i + 1;
            saw_jar = true;
            break;
        }
    }
    if !saw_jar && !source_args.is_empty() {
        start = 1;
    }
    let mut result = Vec::new();
    for arg in source_args.iter().skip(start) {
        if arg.starts_with("--") && arg.contains('=') {
            continue;
        }
        result.push(arg.clone());
    }
    result
}

fn normalize_email(email: &str) -> Result<String, CliError> {
    let normalized = email.trim().to_lowercase();
    if normalized.is_empty() {
        return Err(CliError::Message("Email wajib diisi".to_string()));
    }
    Ok(normalized)
}

fn read_password(argv: &[String]) -> Result<String, CliError> {
    let mut i = 0usize;
    while i + 1 < argv.len() {
        if argv[i] == "--password" {
            return Ok(argv[i + 1].clone());
        }
        i += 1;
    }
    if let Ok(from_env) = std::env::var(ENV_PASSWORD)
        && !from_env.is_empty()
    {
        return Ok(from_env);
    }
    if let Some(typed) = read_console_password("Password (minimal 12 karakter): ")? {
        return Ok(typed);
    }
    Err(CliError::Message(format!(
        "Password belum diberikan. Gunakan --password <password> atau env {}.",
        ENV_PASSWORD
    )))
}

fn read_console_password(prompt: &str) -> Result<Option<String>, CliError> {
    if io::stdin().is_terminal() && io::stderr().is_terminal() {
        eprint!("{}", prompt);
        io::stderr().flush().ok();
        let password = rpassword::read_password().map_err(|e| CliError::Message(e.to_string()))?;
        return Ok(Some(password));
    }
    Ok(None)
}

async fn create_user(pool: &PgPool, argv: &[String]) -> Result<i32, CliError> {
    let Some(email_raw) = argv.first() else {
        tracing::error!("Usage: create-user <email> [--password <password>]");
        return Err(CliError::Exit(1));
    };
    let email = normalize_email(email_raw)?;
    let password = read_password(argv)?;
    validate_password(Some(&password))?;
    let exists: Option<Uuid> = sqlx::query_scalar("SELECT id FROM users WHERE email = $1::citext")
        .bind(&email)
        .fetch_optional(pool)
        .await?;
    if exists.is_some() {
        return Err(CliError::Message("Email sudah terdaftar".to_string()));
    }
    let hash = hash_password(&password)?;
    let id = Uuid::now_v7();
    sqlx::query(
        r#"INSERT INTO users (id, email, password_hash, role)
           VALUES ($1, $2::citext, $3, 'owner'::user_role)"#,
    )
    .bind(id)
    .bind(&email)
    .bind(&hash)
    .execute(pool)
    .await?;
    tracing::info!("Pengguna dibuat: id={} email={}", id, email);
    Ok(0)
}

async fn reset_password(pool: &PgPool, argv: &[String]) -> Result<i32, CliError> {
    let Some(email_raw) = argv.first() else {
        tracing::error!("Usage: reset-password <email> [--password <password>]");
        return Err(CliError::Exit(1));
    };
    let email = normalize_email(email_raw)?;
    let user: Option<(Uuid, String)> =
        sqlx::query_as("SELECT id, email::text FROM users WHERE email = $1::citext")
            .bind(&email)
            .fetch_optional(pool)
            .await?;
    let Some((user_id, stored_email)) = user else {
        return Err(CliError::Message(format!(
            "Pengguna tidak ditemukan: {}",
            email
        )));
    };
    let password = read_password(argv)?;
    validate_password(Some(&password))?;
    let hash = hash_password(&password)?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1")
        .bind(user_id)
        .bind(hash)
        .execute(pool)
        .await?;
    tracing::info!("Password diperbarui untuk: {}", stored_email);
    Ok(0)
}

async fn issue_reset_code(pool: &PgPool, argv: &[String]) -> Result<i32, CliError> {
    let Some(email_raw) = argv.first() else {
        tracing::error!("Usage: issue-reset-code <email>");
        return Err(CliError::Exit(1));
    };
    let email = normalize_email(email_raw)?;
    let user_id: Option<Uuid> = sqlx::query_scalar("SELECT id FROM users WHERE email = $1::citext")
        .bind(&email)
        .fetch_optional(pool)
        .await?;
    let Some(user_id) = user_id else {
        return Err(CliError::Message(format!(
            "Pengguna tidak ditemukan: {}",
            email
        )));
    };
    sqlx::query("DELETE FROM password_resets WHERE user_id = $1")
        .bind(user_id)
        .execute(pool)
        .await?;
    let mut random = [0u8; 10];
    getrandom::fill(&mut random).map_err(|e| CliError::Message(e.to_string()))?;
    let code = hex_upper(&random);
    let token_hash = hex::encode(Sha256::digest(code.as_bytes()));
    let id = Uuid::now_v7();
    sqlx::query(
        r#"INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at, used_at)
           VALUES ($1, $2, $3, NOW() + INTERVAL '30 minutes', NOW(), NULL)"#,
    )
    .bind(id)
    .bind(user_id)
    .bind(token_hash)
    .execute(pool)
    .await?;
    tracing::info!(
        "Kode reset untuk {}: {} (berlaku {} menit, satu-kali)",
        email,
        code,
        30
    );
    Ok(0)
}

fn hex_upper(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

async fn list_users(pool: &PgPool) -> Result<i32, CliError> {
    let rows: Vec<(Uuid, String, String)> = sqlx::query_as(
        "SELECT id, email::text, role::text FROM users ORDER BY created_at ASC, id ASC",
    )
    .fetch_all(pool)
    .await?;
    for (id, email, role) in rows {
        tracing::info!("id={} email={} role={}", id, email, role);
    }
    Ok(0)
}

fn usage() {
    tracing::info!(
        "{}",
        [
            "Perintah CLI:",
            "  create-user <email> [--password <password>]",
            "  reset-password <email> [--password <password>]",
            "  issue-reset-code <email>",
            "  list-users",
        ]
        .join("\n")
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn command_args_skips_jar_and_equals_flags() {
        let args = vec![
            "pet-api".to_string(),
            "--spring.profiles.active=cli".to_string(),
            "app.jar".to_string(),
            "create-user".to_string(),
            "a@b.com".to_string(),
            "--password=ignored".to_string(),
            "--password".to_string(),
            "pw".to_string(),
        ];
        assert_eq!(
            command_args(&args),
            vec!["create-user", "a@b.com", "--password", "pw"]
        );
    }

    #[test]
    fn normalize_email_trims_and_lowercases() {
        assert_eq!(normalize_email("  A@B.COM ").unwrap(), "a@b.com");
        assert!(normalize_email("   ").is_err());
    }

    #[test]
    fn hex_upper_formats_bytes() {
        assert_eq!(hex_upper(&[0x00, 0x1f, 0xa0, 0xff]), "001FA0FF");
    }

    #[test]
    fn cli_command_detects_known_commands() {
        let args = vec!["bin".to_string(), "list-users".to_string()];
        assert_eq!(command_args(&args), vec!["list-users"]);
    }
}
