use crate::extract::Json;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use axum::extract::State;
use axum::response::{IntoResponse, Response};
use http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::error::{AppError, FieldError};
use crate::me::{MeResponse, load_me, set_password, user_by_email};
use crate::session::{
    CurrentUser, SESSION_COOKIE, cookie_value, create_session, delete_session, set_cookie,
};
use crate::state::AppState;

const MIN_PASSWORD_LENGTH: usize = 12;

#[derive(Debug, Deserialize)]
pub struct LoginBody {
    pub email: Option<String>,
    pub password: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct LoginResponse {
    pub user: MeResponse,
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordBody {
    #[serde(rename = "currentPassword")]
    pub current_password: Option<String>,
    #[serde(rename = "newPassword")]
    pub new_password: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ResetPasswordBody {
    pub email: Option<String>,
    pub code: Option<String>,
    #[serde(rename = "newPassword")]
    pub new_password: Option<String>,
}

pub(crate) fn validate_password(password: Option<&str>) -> Result<(), AppError> {
    match password {
        Some(value) if value.chars().count() >= MIN_PASSWORD_LENGTH => Ok(()),
        _ => Err(AppError::bad_request(
            "WEAK_PASSWORD",
            "Password minimal 12 karakter",
        )),
    }
}

pub(crate) fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = argon2::password_hash::SaltString::b64_encode(Uuid::new_v4().as_bytes()).map_err(
        |error| {
            tracing::error!(%error, "gagal membuat salt");
            AppError::internal()
        },
    )?;
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|error| {
            tracing::error!(%error, "gagal menghash password");
            AppError::internal()
        })
}

fn verify_password(password: &str, hash: &str) -> bool {
    match PasswordHash::new(hash) {
        Ok(parsed) => Argon2::default()
            .verify_password(password.as_bytes(), &parsed)
            .is_ok(),
        Err(_) => false,
    }
}

fn client_ip(headers: &HeaderMap) -> &str {
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .unwrap_or("unknown")
        .trim()
}

pub async fn login_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<LoginBody>,
) -> Result<Response, AppError> {
    let mut errors = Vec::new();
    let email = body.email.unwrap_or_default();
    let trimmed_email = email.trim().to_string();
    if trimmed_email.is_empty() || trimmed_email.chars().count() > 254 {
        errors.push(FieldError {
            field: "email".to_string(),
            message: "Email wajib diisi".to_string(),
        });
    }
    let password = body.password.unwrap_or_default();
    if password.is_empty() || password.chars().count() > 200 {
        errors.push(FieldError {
            field: "password".to_string(),
            message: "Password wajib diisi".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }

    state
        .limiter
        .assert_allowed(client_ip(&headers), &trimmed_email, "login")?;
    let normalized = trimmed_email.to_lowercase();
    let found = user_by_email(&state.pool, &normalized)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal mencari pengguna");
            AppError::internal()
        })?;
    let invalid = || {
        state.limiter.record_failure(&normalized, "login");
        AppError::unauthorized("Email atau password salah")
    };
    let (session_user, hash, disabled) = found.ok_or_else(invalid)?;
    if disabled {
        state.limiter.record_failure(&normalized, "login");
        return Err(AppError::unauthorized("Akun dinonaktifkan"));
    }
    if !verify_password(&password, &hash) {
        return Err(invalid());
    }
    state.limiter.record_success(&normalized, "login");

    if let Some(old_session) = cookie_value(&headers, SESSION_COOKIE) {
        let _ = delete_session(&state.pool, &old_session).await;
    }
    let session_id = create_session(&state.pool, &session_user)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal membuat sesi");
            AppError::internal()
        })?;
    let user = load_me(&state.pool, session_user.id).await?;
    let mut response = (StatusCode::OK, Json(LoginResponse { user })).into_response();
    set_cookie(
        response.headers_mut(),
        SESSION_COOKIE,
        &session_id,
        Some(30 * 24 * 60 * 60),
        true,
        state.config.session_cookie_secure,
    );
    Ok(response)
}

pub async fn logout_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    if let Some(session_id) = cookie_value(&headers, SESSION_COOKIE) {
        delete_session(&state.pool, &session_id)
            .await
            .map_err(|error| {
                tracing::error!(%error, "gagal menghapus sesi");
                AppError::internal()
            })?;
    }
    let mut response = StatusCode::OK.into_response();
    set_cookie(
        response.headers_mut(),
        SESSION_COOKIE,
        "",
        Some(0),
        true,
        state.config.session_cookie_secure,
    );
    Ok(response)
}

pub async fn change_password_handler(
    State(state): State<AppState>,
    CurrentUser(session): CurrentUser,
    Json(body): Json<ChangePasswordBody>,
) -> Result<Response, AppError> {
    validate_password(body.new_password.as_deref())?;
    let current = body.current_password.unwrap_or_default();
    let found = user_by_email(&state.pool, &session.email)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal memuat pengguna");
            AppError::internal()
        })?
        .ok_or_else(|| AppError::unauthorized("Tidak terautentikasi"))?;
    if !verify_password(&current, &found.1) {
        return Err(AppError::bad_request(
            "INVALID_CREDENTIALS",
            "Password lama salah",
        ));
    }
    let hash = hash_password(body.new_password.as_deref().unwrap())?;
    set_password(&state.pool, session.id, &hash)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menyimpan password");
            AppError::internal()
        })?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

pub async fn reset_password_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<ResetPasswordBody>,
) -> Result<Response, AppError> {
    let email = body.email.unwrap_or_default().trim().to_lowercase();
    let code = body.code.unwrap_or_default().trim().to_uppercase();
    let new_password = body.new_password.unwrap_or_default();
    let mut errors = Vec::new();
    if email.is_empty() || email.chars().count() > 254 {
        errors.push(FieldError {
            field: "email".to_string(),
            message: "Email wajib diisi".to_string(),
        });
    }
    if code.is_empty() || code.chars().count() > 64 {
        errors.push(FieldError {
            field: "code".to_string(),
            message: "Kode wajib diisi".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }
    state
        .limiter
        .assert_allowed(client_ip(&headers), &email, "reset")?;
    validate_password(Some(&new_password))?;

    let found = user_by_email(&state.pool, &email).await.map_err(|error| {
        tracing::error!(%error, "gagal mencari pengguna");
        AppError::internal()
    })?;
    let Some((user, _, _)) = found else {
        state.limiter.record_failure(&email, "reset");
        return Err(AppError::bad_request(
            "INVALID_RESET_CODE",
            "Kode pemulihan tidak valid atau sudah kedaluwarsa",
        ));
    };
    let token_hash = hex::encode(Sha256::digest(code.as_bytes()));
    let reset_id: Option<Uuid> = sqlx::query_scalar(
        r#"SELECT id FROM password_resets
           WHERE user_id = $1 AND token_hash = $2 AND used_at IS NULL AND expires_at > NOW()"#,
    )
    .bind(user.id)
    .bind(&token_hash)
    .fetch_optional(&state.pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal memeriksa kode pemulihan");
        AppError::internal()
    })?;
    let Some(reset_id) = reset_id else {
        state.limiter.record_failure(&email, "reset");
        return Err(AppError::bad_request(
            "INVALID_RESET_CODE",
            "Kode pemulihan tidak valid atau sudah kedaluwarsa",
        ));
    };
    let hash = hash_password(&new_password)?;
    let mut tx = state.pool.begin().await.map_err(|error| {
        tracing::error!(%error, "gagal memulai transaksi");
        AppError::internal()
    })?;
    sqlx::query("UPDATE password_resets SET used_at = NOW() WHERE id = $1")
        .bind(reset_id)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menandai kode");
            AppError::internal()
        })?;
    sqlx::query("DELETE FROM password_resets WHERE user_id = $1 AND used_at IS NULL")
        .bind(user.id)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menghapus kode lain");
            AppError::internal()
        })?;
    sqlx::query("UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1")
        .bind(user.id)
        .bind(&hash)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menyimpan password");
            AppError::internal()
        })?;
    sqlx::query("DELETE FROM SPRING_SESSION WHERE PRINCIPAL_NAME = $1")
        .bind(&user.email)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal mengakhiri sesi");
            AppError::internal()
        })?;
    tx.commit().await.map_err(|error| {
        tracing::error!(%error, "gagal mengcommit transaksi");
        AppError::internal()
    })?;
    state.limiter.record_success(&email, "reset");
    Ok(StatusCode::NO_CONTENT.into_response())
}
