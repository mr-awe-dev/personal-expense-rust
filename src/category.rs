use crate::extract::Json;
use crate::extract::Path;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{AppError, FieldError};
use crate::session::CurrentUser;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct ListParams {
    #[serde(rename = "type")]
    pub r#type: Option<String>,
    #[serde(rename = "includeArchived", default)]
    pub include_archived: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct CreateCategoryRequest {
    pub name: String,
    #[serde(default)]
    pub r#type: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
pub struct UpdateCategoryRequest {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub archived: Option<bool>,
}

#[derive(Debug, Serialize)]
pub struct CategoryResponse {
    pub id: Uuid,
    pub r#type: String,
    pub name: String,
    pub archived: bool,
    #[serde(rename = "createdAt")]
    pub created_at: DateTime<Utc>,
}

type CategoryRow = (Uuid, String, String, bool, DateTime<Utc>);

const SELECT_CATEGORY: &str = r#"
    SELECT id, type::text, name, archived, created_at
    FROM categories
    WHERE id = $1 AND user_id = $2
"#;

fn to_response(row: CategoryRow) -> CategoryResponse {
    let (id, type_name, name, archived, created_at) = row;
    CategoryResponse {
        id,
        r#type: type_name.to_uppercase(),
        name,
        archived,
        created_at,
    }
}

fn name_key(name: &str) -> String {
    name.trim().to_lowercase()
}

fn type_label(type_name: &str) -> &'static str {
    if type_name.eq_ignore_ascii_case("income") {
        "Sumber pemasukan"
    } else {
        "Kategori"
    }
}

fn parse_tx_type(value: Option<&str>) -> Result<Option<&'static str>, AppError> {
    match value {
        None => Ok(None),
        Some(v) if v.eq_ignore_ascii_case("income") => Ok(Some("income")),
        Some(v) if v.eq_ignore_ascii_case("expense") => Ok(Some("expense")),
        Some(_) => Err(AppError::bad_request(
            "MALFORMED_REQUEST",
            "Permintaan tidak dapat dibaca",
        )),
    }
}

fn parse_uuid(value: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(value)
        .map_err(|_| AppError::bad_request("MALFORMED_REQUEST", "Permintaan tidak dapat dibaca"))
}

fn internal(error: sqlx::Error, context: &str) -> AppError {
    tracing::error!(%error, context);
    AppError::internal()
}

async fn category_exists(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    type_name: &str,
    key: &str,
    exclude_id: Option<Uuid>,
) -> Result<bool, AppError> {
    sqlx::query_scalar::<_, bool>(
        r#"SELECT EXISTS (
               SELECT 1 FROM categories
               WHERE user_id = $1 AND type::text = $2 AND name_key = $3
                 AND ($4::uuid IS NULL OR id <> $4)
           )"#,
    )
    .bind(user_id)
    .bind(type_name)
    .bind(key)
    .bind(exclude_id)
    .fetch_one(pool)
    .await
    .map_err(|error| internal(error, "gagal cek nama kategori"))
}

pub async fn list_categories_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    crate::extract::Query(params): crate::extract::Query<ListParams>,
) -> Result<crate::extract::Json<Vec<CategoryResponse>>, AppError> {
    let type_filter = parse_tx_type(params.r#type.as_deref())?;
    let include_archived = params.include_archived.unwrap_or(false);

    let rows: Vec<CategoryRow> = sqlx::query_as(
        r#"SELECT id, type::text, name, archived, created_at
           FROM categories
           WHERE user_id = $1
             AND ($2::text IS NULL OR type::text = $2)
             AND ($3::boolean OR archived = false)
           ORDER BY created_at ASC, id ASC"#,
    )
    .bind(user.id)
    .bind(type_filter)
    .bind(include_archived)
    .fetch_all(&state.pool)
    .await
    .map_err(|error| internal(error, "gagal memuat daftar kategori"))?;

    Ok(Json(rows.into_iter().map(to_response).collect()))
}

pub async fn create_category_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    crate::extract::Json(request): crate::extract::Json<CreateCategoryRequest>,
) -> Result<(StatusCode, crate::extract::Json<CategoryResponse>), AppError> {
    let mut errors = Vec::new();
    let type_name = match parse_tx_type(request.r#type.as_deref()) {
        Ok(Some(value)) => value,
        Ok(None) => {
            errors.push(FieldError {
                field: "type".to_string(),
                message: "Jenis kategori harus diisi".to_string(),
            });
            return Err(AppError::validation(errors));
        }
        Err(_) => {
            errors.push(FieldError {
                field: "type".to_string(),
                message: "Jenis kategori tidak dikenal".to_string(),
            });
            return Err(AppError::validation(errors));
        }
    };
    let length = request.name.chars().count();
    if length == 0 || request.name.trim().is_empty() {
        errors.push(FieldError {
            field: "name".to_string(),
            message: "Nama harus diisi".to_string(),
        });
    } else if length > 50 {
        errors.push(FieldError {
            field: "name".to_string(),
            message: "Maksimal 50 karakter".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }

    let key = name_key(&request.name);
    if category_exists(&state.pool, user.id, type_name, &key, None).await? {
        return Err(AppError::conflict(format!(
            "{} \"{}\" sudah ada",
            type_label(type_name),
            key
        )));
    }

    let row: CategoryRow = sqlx::query_as(
        r#"INSERT INTO categories (id, user_id, type, name, name_key, archived, created_at, updated_at)
           VALUES ($1, $2, $3::tx_type, $4, $5, false, NOW(), NOW())
           RETURNING id, type::text, name, archived, created_at"#,
    )
    .bind(Uuid::now_v7())
    .bind(user.id)
    .bind(type_name)
    .bind(&request.name)
    .bind(&key)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        if error
            .as_database_error()
            .and_then(|db| db.code())
            .as_deref()
            == Some("23505")
        {
            AppError::conflict(format!(
                "{} \"{}\" sudah ada",
                type_label(type_name),
                key
            ))
        } else {
            internal(error, "gagal membuat kategori")
        }
    })?;

    Ok((StatusCode::CREATED, Json(to_response(row))))
}

pub async fn get_category_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<crate::extract::Json<CategoryResponse>, AppError> {
    let category_id = parse_uuid(&id)?;
    let row: Option<CategoryRow> = sqlx::query_as(SELECT_CATEGORY)
        .bind(category_id)
        .bind(user.id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|error| internal(error, "gagal memuat kategori"))?;
    let row = row.ok_or_else(|| AppError::not_found("Kategori tidak ditemukan"))?;
    Ok(Json(to_response(row)))
}

pub async fn update_category_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    crate::extract::Json(request): crate::extract::Json<UpdateCategoryRequest>,
) -> Result<crate::extract::Json<CategoryResponse>, AppError> {
    let category_id = parse_uuid(&id)?;
    let mut errors = Vec::new();
    if let Some(name) = &request.name {
        let length = name.chars().count();
        if length == 0 || name.trim().is_empty() {
            errors.push(FieldError {
                field: "name".to_string(),
                message: "Nama harus diisi".to_string(),
            });
        } else if length > 50 {
            errors.push(FieldError {
                field: "name".to_string(),
                message: "Maksimal 50 karakter".to_string(),
            });
        }
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }

    let existing: Option<CategoryRow> = sqlx::query_as(SELECT_CATEGORY)
        .bind(category_id)
        .bind(user.id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|error| internal(error, "gagal memuat kategori"))?;
    let existing = existing.ok_or_else(|| AppError::not_found("Kategori tidak ditemukan"))?;

    if request.name.is_none() && request.archived.is_none() {
        return Ok(Json(to_response(existing)));
    }

    let key = request.name.as_deref().map(name_key);
    if let Some(key) = &key {
        let type_name = existing.1.to_lowercase();
        if category_exists(&state.pool, user.id, &type_name, key, Some(category_id)).await? {
            return Err(AppError::conflict(format!(
                "{} \"{}\" sudah ada",
                type_label(&type_name),
                key
            )));
        }
    }

    let row: CategoryRow = sqlx::query_as(
        r#"UPDATE categories
           SET name = COALESCE($3, name),
               name_key = COALESCE($4, name_key),
               archived = COALESCE($5, archived),
               updated_at = NOW()
           WHERE id = $1 AND user_id = $2
           RETURNING id, type::text, name, archived, created_at"#,
    )
    .bind(category_id)
    .bind(user.id)
    .bind(request.name.as_deref())
    .bind(key.as_deref())
    .bind(request.archived)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| {
        if matches!(error, sqlx::Error::RowNotFound) {
            AppError::not_found("Kategori tidak ditemukan")
        } else if error
            .as_database_error()
            .and_then(|db| db.code())
            .as_deref()
            == Some("23505")
        {
            AppError::conflict(format!(
                "{} \"{}\" sudah ada",
                type_label(&existing.1),
                key.as_deref().unwrap_or_default()
            ))
        } else {
            internal(error, "gagal memperbarui kategori")
        }
    })?;

    Ok(Json(to_response(row)))
}

pub async fn delete_category_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<StatusCode, AppError> {
    let category_id = parse_uuid(&id)?;
    let type_name: Option<String> =
        sqlx::query_scalar(r#"SELECT type::text FROM categories WHERE id = $1 AND user_id = $2"#)
            .bind(category_id)
            .bind(user.id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|error| internal(error, "gagal memuat kategori"))?;
    let type_name = type_name.ok_or_else(|| AppError::not_found("Kategori tidak ditemukan"))?;

    let in_use: bool = sqlx::query_scalar(
        r#"SELECT EXISTS (
               SELECT 1 FROM transactions WHERE category_id = $1 AND user_id = $2
           )"#,
    )
    .bind(category_id)
    .bind(user.id)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| internal(error, "gagal cek penggunaan kategori"))?;
    if in_use {
        return Err(AppError::conflict(format!(
            "{} sedang dipakai, gunakan arsip",
            type_label(&type_name)
        )));
    }

    let result = sqlx::query("DELETE FROM categories WHERE id = $1 AND user_id = $2")
        .bind(category_id)
        .bind(user.id)
        .execute(&state.pool)
        .await
        .map_err(|error| internal(error, "gagal menghapus kategori"))?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("Kategori tidak ditemukan"));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn name_key_strips_and_lowercases() {
        assert_eq!(name_key("  Makan Pagi  "), "makan pagi");
    }

    #[test]
    fn tx_type_accepts_known_values_only() {
        assert_eq!(parse_tx_type(Some("EXPENSE")).ok(), Some(Some("expense")));
        assert_eq!(parse_tx_type(Some("income")).ok(), Some(Some("income")));
        assert!(parse_tx_type(Some("other")).is_err());
        assert_eq!(parse_tx_type(None).ok(), Some(None));
    }
}
