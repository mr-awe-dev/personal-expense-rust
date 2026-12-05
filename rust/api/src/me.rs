use crate::extract::Json;
use axum::extract::State;
use axum::response::{IntoResponse, Response};
use chrono::{DateTime, Utc};
use http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;
use crate::session::{CurrentUser, SessionUser};
use crate::state::AppState;

#[derive(Debug, Serialize)]
pub struct MeResponse {
    pub id: Uuid,
    pub email: String,
    #[serde(rename = "displayName", skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    pub timezone: String,
    #[serde(rename = "dailyLimit", skip_serializing_if = "Option::is_none")]
    pub daily_limit: Option<i64>,
    pub role: String,
    #[serde(rename = "createdAt")]
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateMeRequest {
    #[serde(rename = "displayName")]
    pub display_name: Option<String>,
    pub timezone: Option<String>,
    #[serde(rename = "dailyLimit")]
    pub daily_limit: Option<i64>,
}

#[derive(Debug, sqlx::FromRow)]
struct UserRow {
    id: Uuid,
    email: String,
    display_name: Option<String>,
    timezone: String,
    daily_limit: Option<i64>,
    role: String,
    created_at: DateTime<Utc>,
}

impl From<UserRow> for MeResponse {
    fn from(row: UserRow) -> Self {
        Self {
            id: row.id,
            email: row.email,
            display_name: row.display_name,
            timezone: row.timezone,
            daily_limit: row.daily_limit,
            role: row.role,
            created_at: row.created_at,
        }
    }
}

pub async fn load_me(pool: &PgPool, user_id: Uuid) -> Result<MeResponse, AppError> {
    let row: Option<UserRow> = sqlx::query_as(
        r#"SELECT id, email, display_name, timezone, daily_limit, role::text, created_at
           FROM users WHERE id = $1"#,
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal memuat profil");
        AppError::internal()
    })?;
    row.map(MeResponse::from)
        .ok_or_else(|| AppError::unauthorized("Tidak terautentikasi"))
}

pub async fn me_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Json<MeResponse>, AppError> {
    load_me(&state.pool, user.id).await.map(Json)
}

pub async fn update_me_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    body: Option<Json<UpdateMeRequest>>,
) -> Result<Json<MeResponse>, AppError> {
    let Some(Json(request)) = body else {
        return load_me(&state.pool, user.id).await.map(Json);
    };
    let mut errors = Vec::new();
    if let Some(name) = &request.display_name
        && name.chars().count() > 80
    {
        errors.push(crate::error::FieldError {
            field: "displayName".to_string(),
            message: "Maksimal 80 karakter".to_string(),
        });
    }
    if let Some(timezone) = &request.timezone
        && !valid_timezone(timezone)
    {
        errors.push(crate::error::FieldError {
            field: "timezone".to_string(),
            message: "Zona waktu tidak dikenal".to_string(),
        });
    }
    if let Some(limit) = request.daily_limit
        && !(0..=999_999_999_999).contains(&limit)
    {
        errors.push(crate::error::FieldError {
            field: "dailyLimit".to_string(),
            message: "Nilai di luar rentang".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }

    sqlx::query(
        r#"UPDATE users SET
             display_name = CASE WHEN $2::boolean THEN NULLIF(BTRIM($3), '') ELSE display_name END,
             timezone     = COALESCE($4, timezone),
             daily_limit  = COALESCE($5, daily_limit),
             updated_at   = NOW()
           WHERE id = $1"#,
    )
    .bind(user.id)
    .bind(request.display_name.is_some())
    .bind(request.display_name.as_deref().unwrap_or(""))
    .bind(request.timezone.as_deref())
    .bind(request.daily_limit)
    .execute(&state.pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal memperbarui profil");
        AppError::internal()
    })?;
    load_me(&state.pool, user.id).await.map(Json)
}

fn valid_timezone(value: &str) -> bool {
    if value.is_empty() || value.len() > 64 {
        return false;
    }
    let mut parts = value.split('/');
    let first = match parts.next() {
        Some(part) => part,
        None => return false,
    };
    if first.is_empty() || !first.as_bytes()[0].is_ascii_alphabetic() {
        return false;
    }
    parts.all(|part| {
        !part.is_empty()
            && part.bytes().all(|byte| {
                byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'+' || byte == b'-'
            })
    })
}

pub async fn user_by_email(
    pool: &PgPool,
    email: &str,
) -> Result<Option<(SessionUser, String, bool)>, sqlx::Error> {
    let row: Option<(Uuid, String, String, Option<String>, String, bool)> = sqlx::query_as(
        r#"SELECT id, email, role::text, display_name, password_hash, disabled_at IS NOT NULL
           FROM users WHERE email = $1::citext"#,
    )
    .bind(email)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|(id, email, role, display_name, hash, disabled)| {
        (
            SessionUser {
                id,
                email,
                role,
                display_name,
            },
            hash,
            disabled,
        )
    }))
}

pub async fn set_password(pool: &PgPool, user_id: Uuid, hash: &str) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1")
        .bind(user_id)
        .bind(hash)
        .execute(pool)
        .await
        .map(|_| ())
}

#[allow(dead_code)]
pub async fn kill_sessions(pool: &PgPool, email: &str) -> Result<(), sqlx::Error> {
    sqlx::query("DELETE FROM SPRING_SESSION WHERE PRINCIPAL_NAME = $1")
        .bind(email)
        .execute(pool)
        .await
        .map(|_| ())
}

#[allow(dead_code)]
pub async fn no_content() -> Response {
    StatusCode::NO_CONTENT.into_response()
}
