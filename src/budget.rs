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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BudgetPeriod {
    #[serde(rename = "DAILY")]
    Daily,
    #[serde(rename = "MONTHLY")]
    Monthly,
}

impl BudgetPeriod {
    fn as_db(self) -> &'static str {
        match self {
            Self::Daily => "daily",
            Self::Monthly => "monthly",
        }
    }

    fn from_db(value: &str) -> Option<Self> {
        match value {
            "daily" => Some(Self::Daily),
            "monthly" => Some(Self::Monthly),
            _ => None,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct UpsertBudgetRequest {
    #[serde(default)]
    pub period: Option<String>,
    #[serde(default)]
    pub amount: Option<i64>,
    #[serde(default)]
    pub description: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct BudgetResponse {
    #[serde(rename = "categoryId")]
    pub category_id: Uuid,
    #[serde(rename = "categoryName")]
    pub category_name: String,
    #[serde(rename = "categoryArchived")]
    pub category_archived: bool,
    pub period: BudgetPeriod,
    pub amount: i64,
    pub description: String,
    #[serde(rename = "createdAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "updatedAt")]
    pub updated_at: DateTime<Utc>,
}

fn internal(error: sqlx::Error, context: &str) -> AppError {
    tracing::error!(%error, context);
    AppError::internal()
}

fn parse_uuid(value: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(value)
        .map_err(|_| AppError::bad_request("MALFORMED_REQUEST", "Permintaan tidak dapat dibaca"))
}

fn validate(request: &UpsertBudgetRequest) -> Result<(BudgetPeriod, i64, String), AppError> {
    let mut errors = Vec::new();
    let period = match request.period.as_deref() {
        None => {
            errors.push(FieldError {
                field: "period".to_string(),
                message: "Periode harus diisi".to_string(),
            });
            None
        }
        Some("DAILY") => Some(BudgetPeriod::Daily),
        Some("MONTHLY") => Some(BudgetPeriod::Monthly),
        Some(_) => {
            errors.push(FieldError {
                field: "period".to_string(),
                message: "Periode harus DAILY atau MONTHLY".to_string(),
            });
            None
        }
    };

    let amount = match request.amount {
        None => {
            errors.push(FieldError {
                field: "amount".to_string(),
                message: "Jumlah harus diisi".to_string(),
            });
            None
        }
        Some(value) if !(0..=999_999_999_999).contains(&value) => {
            errors.push(FieldError {
                field: "amount".to_string(),
                message: "Jumlah di luar rentang".to_string(),
            });
            None
        }
        Some(value) => Some(value),
    };

    if let Some(description) = &request.description
        && description.chars().count() > 200
    {
        errors.push(FieldError {
            field: "description".to_string(),
            message: "Maksimal 200 karakter".to_string(),
        });
    }

    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }
    Ok((
        period.expect("periode tervalidasi"),
        amount.expect("jumlah tervalidasi"),
        request
            .description
            .as_deref()
            .unwrap_or("")
            .trim()
            .to_string(),
    ))
}

pub async fn list_budgets_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Json<Vec<BudgetResponse>>, AppError> {
    type Row = (
        Uuid,
        String,
        bool,
        String,
        i64,
        String,
        DateTime<Utc>,
        DateTime<Utc>,
    );
    let rows: Vec<Row> = sqlx::query_as(
        r#"SELECT b.category_id, c.name AS category_name, c.archived AS category_archived,
                  b.period::text, b.amount, b.description, b.created_at, b.updated_at
           FROM budgets b
           JOIN categories c ON c.id = b.category_id
           WHERE b.user_id = $1
           ORDER BY c.name ASC, b.category_id ASC"#,
    )
    .bind(user.id)
    .fetch_all(&state.pool)
    .await
    .map_err(|error| internal(error, "gagal memuat daftar budget"))?;

    let mut result = Vec::with_capacity(rows.len());
    for (
        category_id,
        category_name,
        category_archived,
        period,
        amount,
        description,
        created_at,
        updated_at,
    ) in rows
    {
        let period = BudgetPeriod::from_db(&period).ok_or_else(AppError::internal)?;
        result.push(BudgetResponse {
            category_id,
            category_name,
            category_archived,
            period,
            amount,
            description,
            created_at,
            updated_at,
        });
    }
    Ok(Json(result))
}

pub async fn upsert_budget_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(category_id): Path<String>,
    crate::extract::Json(request): crate::extract::Json<UpsertBudgetRequest>,
) -> Result<crate::extract::Json<BudgetResponse>, AppError> {
    let category_id = parse_uuid(&category_id)?;
    let (period, amount, description) = validate(&request)?;

    let category: Option<(String, String, bool)> = sqlx::query_as(
        r#"SELECT c.type::text, c.name, c.archived
           FROM categories c
           WHERE c.id = $1 AND c.user_id = $2"#,
    )
    .bind(category_id)
    .bind(user.id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|error| internal(error, "gagal memuat kategori budget"))?;
    let Some((cat_type, cat_name, cat_archived)) = category else {
        return Err(AppError::not_found("Kategori tidak ditemukan"));
    };
    if cat_type != "expense" {
        return Err(AppError::unprocessable(
            "Budget hanya untuk kategori pengeluaran",
        ));
    }

    let row: (chrono::DateTime<chrono::Utc>, chrono::DateTime<chrono::Utc>) = sqlx::query_as(
        r#"INSERT INTO budgets (id, user_id, category_id, period, amount, description, created_at, updated_at)
           VALUES ($1, $2, $3, $4::budget_period, $5, $6, NOW(), NOW())
           ON CONFLICT (user_id, category_id) DO UPDATE SET
               period = EXCLUDED.period,
               amount = EXCLUDED.amount,
               description = EXCLUDED.description,
               updated_at = NOW()
           RETURNING created_at, updated_at"#,
    )
    .bind(Uuid::now_v7())
    .bind(user.id)
    .bind(category_id)
    .bind(period.as_db())
    .bind(amount)
    .bind(&description)
    .fetch_one(&state.pool)
    .await
    .map_err(|error| internal(error, "gagal menyimpan budget"))?;

    Ok(crate::extract::Json(BudgetResponse {
        category_id,
        category_name: cat_name,
        category_archived: cat_archived,
        period,
        amount,
        description,
        created_at: row.0,
        updated_at: row.1,
    }))
}

pub async fn delete_budget_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(category_id): Path<String>,
) -> Result<StatusCode, AppError> {
    let category_id = parse_uuid(&category_id)?;
    let result = sqlx::query("DELETE FROM budgets WHERE category_id = $1 AND user_id = $2")
        .bind(category_id)
        .bind(user.id)
        .execute(&state.pool)
        .await
        .map_err(|error| internal(error, "gagal menghapus budget"))?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("Budget tidak ditemukan"));
    }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn period_round_trips_between_db_and_api() {
        assert_eq!(BudgetPeriod::from_db("daily"), Some(BudgetPeriod::Daily));
        assert_eq!(BudgetPeriod::Monthly.as_db(), "monthly");
        assert_eq!(BudgetPeriod::from_db("unknown"), None);
    }

    #[test]
    fn validation_rejects_negative_amount() {
        let request = UpsertBudgetRequest {
            period: Some("DAILY".to_string()),
            amount: Some(-1),
            description: None,
        };
        assert_eq!(validate(&request).unwrap_err().code, "VALIDATION_ERROR");
    }

    #[test]
    fn validation_trims_description() {
        let request = UpsertBudgetRequest {
            period: Some("MONTHLY".to_string()),
            amount: Some(10_000),
            description: Some("  catatan  ".to_string()),
        };
        let (_, amount, description) = validate(&request).expect("valid");
        assert_eq!(amount, 10_000);
        assert_eq!(description, "catatan");
    }
}
