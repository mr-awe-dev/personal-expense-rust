use axum::extract::{FromRequestParts, State};
use axum::http::request::Parts;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use http::{HeaderMap, HeaderValue, Method, header};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;
use crate::state::AppState;

pub const SESSION_COOKIE: &str = "PET_SESSION";
pub const CSRF_COOKIE: &str = "XSRF-TOKEN";
pub const CSRF_HEADER: &str = "x-xsrf-token";
const SESSION_SECONDS: i64 = 30 * 24 * 60 * 60;
const ATTRIBUTE_NAME: &str = "SPRING_SECURITY_CONTEXT";

/// Payload sesi Rust di `SPRING_SESSION_ATTRIBUTES.ATTRIBUTE_BYTES` (ADR-006).
/// Baris dengan payload Java-serialized tidak dapat dibaca dan dianggap anonim.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SessionUser {
    pub id: Uuid,
    pub email: String,
    pub role: String,
    pub display_name: Option<String>,
}

/// Extractor untuk endpoint yang butuh sesi. Sesi absen atau tidak terbaca → 401.
pub struct CurrentUser(pub SessionUser);

impl FromRequestParts<AppState> for CurrentUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let session_id = cookie_value(&parts.headers, SESSION_COOKIE)
            .ok_or_else(|| AppError::unauthorized("Tidak terautentikasi"))?;
        let user = load_session(&state.pool, &session_id)
            .await
            .map_err(|error| {
                tracing::error!(%error, "gagal memuat sesi");
                AppError::internal()
            })?
            .ok_or_else(|| AppError::unauthorized("Sesi tidak valid, silakan masuk lagi"))?;
        Ok(CurrentUser(user))
    }
}

pub fn cookie_value(headers: &HeaderMap, name: &str) -> Option<String> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(';'))
        .find_map(|part| {
            let (key, value) = part.trim().split_once('=')?;
            (key == name).then(|| value.trim().to_string())
        })
}

pub fn set_cookie(
    headers: &mut HeaderMap,
    name: &str,
    value: &str,
    max_age: Option<u64>,
    http_only: bool,
    secure: bool,
) {
    let mut cookie = format!("{name}={value}; Path=/; SameSite=Lax");
    if http_only {
        cookie.push_str("; HttpOnly");
    }
    if secure {
        cookie.push_str("; Secure");
    }
    if let Some(age) = max_age {
        cookie.push_str(&format!("; Max-Age={age}"));
    }
    if let Ok(header_value) = HeaderValue::from_str(&cookie) {
        headers.append(header::SET_COOKIE, header_value);
    }
}

/// Buat baris sesi baru dan kembalikan `SESSION_ID` untuk cookie.
pub async fn create_session(pool: &PgPool, user: &SessionUser) -> Result<String, sqlx::Error> {
    let primary_id = Uuid::new_v4();
    let session_id = Uuid::new_v4();
    let now = chrono::Utc::now().timestamp_millis();
    let expiry = now + SESSION_SECONDS * 1000;
    let payload = serde_json::to_vec(user).map_err(|error| sqlx::Error::Encode(Box::new(error)))?;

    let mut tx = pool.begin().await?;
    sqlx::query(
        r#"INSERT INTO SPRING_SESSION
           (PRIMARY_ID, SESSION_ID, CREATION_TIME, LAST_ACCESS_TIME, MAX_INACTIVE_INTERVAL, EXPIRY_TIME, PRINCIPAL_NAME)
           VALUES ($1::text, $2::text, $3, $3, $4, $5, $6)"#,
    )
    .bind(primary_id.to_string())
    .bind(session_id.to_string())
    .bind(now)
    .bind(SESSION_SECONDS as i32)
    .bind(expiry)
    .bind(&user.email)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        r#"INSERT INTO SPRING_SESSION_ATTRIBUTES (SESSION_PRIMARY_ID, ATTRIBUTE_NAME, ATTRIBUTE_BYTES)
           VALUES ($1::text, $2, $3)"#,
    )
    .bind(primary_id.to_string())
    .bind(ATTRIBUTE_NAME)
    .bind(payload)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(session_id.to_string())
}

pub async fn load_session(
    pool: &PgPool,
    session_id: &str,
) -> Result<Option<SessionUser>, sqlx::Error> {
    let session_uuid: Uuid = match Uuid::parse_str(session_id) {
        Ok(value) => value,
        Err(_) => return Ok(None),
    };
    let now = chrono::Utc::now().timestamp_millis();
    let row: Option<(String, Vec<u8>)> = sqlx::query_as(
        r#"SELECT s.PRIMARY_ID, a.ATTRIBUTE_BYTES
           FROM SPRING_SESSION s
           JOIN SPRING_SESSION_ATTRIBUTES a ON a.SESSION_PRIMARY_ID = s.PRIMARY_ID
           WHERE s.SESSION_ID = $1::text
             AND a.ATTRIBUTE_NAME = $2
             AND s.EXPIRY_TIME > $3"#,
    )
    .bind(session_uuid.to_string())
    .bind(ATTRIBUTE_NAME)
    .bind(now)
    .fetch_optional(pool)
    .await?;
    let Some((primary_id, bytes)) = row else {
        return Ok(None);
    };
    let expiry = now + SESSION_SECONDS * 1000;
    let _ = sqlx::query(
        r#"UPDATE SPRING_SESSION SET LAST_ACCESS_TIME = $1, EXPIRY_TIME = $2 WHERE PRIMARY_ID = $3"#,
    )
    .bind(now)
    .bind(expiry)
    .bind(primary_id)
    .execute(pool)
    .await;
    let session: SessionUser = match serde_json::from_slice(&bytes) {
        Ok(value) => value,
        Err(_) => return Ok(None),
    };
    let active: Option<(String, Option<String>)> = sqlx::query_as(
        r#"SELECT role::text, display_name FROM users
           WHERE id = $1 AND disabled_at IS NULL"#,
    )
    .bind(session.id)
    .fetch_optional(pool)
    .await?;
    let Some((role, display_name)) = active else {
        return Ok(None);
    };
    Ok(Some(SessionUser {
        id: session.id,
        email: session.email,
        role,
        display_name,
    }))
}

pub async fn delete_session(pool: &PgPool, session_id: &str) -> Result<(), sqlx::Error> {
    let session_uuid: Uuid = match Uuid::parse_str(session_id) {
        Ok(value) => value,
        Err(_) => return Ok(()),
    };
    sqlx::query("DELETE FROM SPRING_SESSION WHERE SESSION_ID = $1::text")
        .bind(session_uuid.to_string())
        .execute(pool)
        .await?;
    Ok(())
}

/// Path publik yang tidak memerlukan autentikasi, setara SecurityConfig Java.
pub fn is_public_path(path: &str) -> bool {
    matches!(
        path,
        "/api/v1/health"
            | "/api/v1/auth/login"
            | "/api/v1/auth/reset-password"
            | "/actuator/health"
            | "/v3/api-docs"
            | "/swagger-ui.html"
    ) || path.starts_with("/actuator/health/")
        || path.starts_with("/v3/api-docs/")
        || path.starts_with("/swagger-ui/")
}

/// Deny-by-default: selain path publik, semua request butuh sesi valid.
/// Sesi tidak ada/tidak valid/tidak terbaca (ADR-006) ��' 401 UNAUTHORIZED.
pub async fn authz_middleware(
    State(state): State<AppState>,
    request: axum::extract::Request,
    next: Next,
) -> Response {
    let path = request.uri().path();
    if is_public_path(path) {
        return next.run(request).await;
    }
    let Some(session_id) = cookie_value(request.headers(), SESSION_COOKIE) else {
        return AppError::unauthorized("Tidak terautentikasi").into_response();
    };
    match load_session(&state.pool, &session_id).await {
        Ok(Some(user)) => {
            tracing::Span::current().record("user_id", tracing::field::display(user.id));
            let mut response = next.run(request).await;
            response
                .extensions_mut()
                .insert(crate::request_id::LoggedUserId(user.id));
            response
        }
        Ok(None) => AppError::unauthorized("Tidak terautentikasi").into_response(),
        Err(error) => {
            tracing::error!(%error, "gagal memuat sesi untuk authz");
            AppError::internal().into_response()
        }
    }
}

/// CSRF: cookie `XSRF-TOKEN` selalu ada, header `X-XSRF-TOKEN` wajib sama untuk metode berubah.
pub async fn csrf_middleware(
    State(state): State<AppState>,
    request: axum::extract::Request,
    next: Next,
) -> Response {
    let token =
        cookie_value(request.headers(), CSRF_COOKIE).unwrap_or_else(|| Uuid::new_v4().to_string());
    let method = request.method().clone();
    let supplied = request
        .headers()
        .get(CSRF_HEADER)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
        .to_string();

    let reject = method != Method::GET
        && method != Method::HEAD
        && method != Method::OPTIONS
        && supplied != token;
    let mut response = if reject {
        AppError::forbidden("Akses ditolak").into_response()
    } else {
        next.run(request).await
    };
    if cookie_value(response.headers(), CSRF_COOKIE).is_none() {
        set_cookie(
            response.headers_mut(),
            CSRF_COOKIE,
            &token,
            None,
            false,
            state.config.session_cookie_secure,
        );
    }
    response
}
