use crate::extract::Json;
use axum::extract::{Query, State};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::error::AppError;
use crate::session::CurrentUser;
use crate::state::AppState;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum TodayStatus {
    Aman,
    Waspada,
    Melebihi,
}

impl TodayStatus {
    fn of(limit: i64, spent: i64) -> Self {
        if limit <= 0 {
            return if spent > 0 {
                Self::Melebihi
            } else {
                Self::Aman
            };
        }
        let ratio = spent as f64 / limit as f64;
        if ratio < 0.8 {
            Self::Aman
        } else if ratio <= 1.0 {
            Self::Waspada
        } else {
            Self::Melebihi
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct TodayQuery {
    pub date: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
pub struct TodayResponse {
    pub date: NaiveDate,
    #[serde(rename = "dailyLimit", skip_serializing_if = "Option::is_none")]
    pub daily_limit: Option<i64>,
    #[serde(rename = "spentToday")]
    pub spent_today: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remaining: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub status: Option<TodayStatus>,
    pub categories: Vec<TodayCategory>,
}

#[derive(Debug, Serialize)]
pub struct TodayCategory {
    #[serde(rename = "categoryId")]
    pub category_id: Uuid,
    #[serde(rename = "categoryName")]
    pub category_name: String,
    #[serde(rename = "categoryArchived")]
    pub category_archived: bool,
    #[serde(rename = "limitAmount")]
    pub limit_amount: i64,
    pub spent: i64,
    pub remaining: i64,
}

pub async fn today_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<TodayQuery>,
) -> Result<Json<TodayResponse>, AppError> {
    let profile = sqlx::query("SELECT daily_limit, timezone FROM users WHERE id = $1")
        .bind(user.id)
        .fetch_optional(&state.pool)
        .await
        .map_err(db_err)?
        .ok_or_else(|| AppError::not_found("Pengguna tidak ditemukan"))?;
    let daily_limit: Option<i64> = profile.get("daily_limit");
    let timezone: String = profile.get("timezone");
    let today = q.date.unwrap_or_else(|| local_today(&timezone));

    let spent_today: i64 = sqlx::query_scalar(
        r#"SELECT COALESCE(SUM(amount), 0)::bigint FROM transactions
            WHERE user_id = $1 AND date = $2 AND type = 'expense' AND closing_id IS NULL"#,
    )
    .bind(user.id)
    .bind(today)
    .fetch_one(&state.pool)
    .await
    .map_err(db_err)?;

    let rows = sqlx::query(
        r#"SELECT b.category_id, c.name AS category_name, c.archived AS category_archived,
                  b.amount AS limit_amount, COALESCE(s.spent, 0)::bigint AS spent
             FROM budgets b
             JOIN categories c ON c.id = b.category_id
             LEFT JOIN (
                SELECT t.category_id, SUM(t.amount) AS spent FROM transactions t
                 WHERE t.user_id = $1 AND t.date = $2 AND t.type = 'expense' AND t.closing_id IS NULL AND t.category_id IS NOT NULL
                 GROUP BY t.category_id
             ) s ON s.category_id = b.category_id
            WHERE b.user_id = $1 AND b.period = 'daily'
            ORDER BY c.name ASC, b.category_id ASC"#,
    ).bind(user.id).bind(today).fetch_all(&state.pool).await.map_err(db_err)?;

    let categories = rows
        .into_iter()
        .map(|r| {
            let limit_amount: i64 = r.get("limit_amount");
            let spent: i64 = r.get("spent");
            TodayCategory {
                category_id: r.get("category_id"),
                category_name: r.get("category_name"),
                category_archived: r.get("category_archived"),
                limit_amount,
                spent,
                remaining: limit_amount - spent,
            }
        })
        .collect();

    let (remaining, status) = if let Some(limit) = daily_limit {
        (
            Some(limit - spent_today),
            Some(TodayStatus::of(limit, spent_today)),
        )
    } else {
        (None, None)
    };

    Ok(Json(TodayResponse {
        date: today,
        daily_limit,
        spent_today,
        remaining,
        status,
        categories,
    }))
}

fn local_today(timezone: &str) -> NaiveDate {
    timezone
        .parse::<chrono_tz::Tz>()
        .map(|tz| chrono::Utc::now().with_timezone(&tz).date_naive())
        .unwrap_or_else(|_| chrono::Utc::now().date_naive())
}
fn db_err(e: sqlx::Error) -> AppError {
    tracing::error!(%e, "db error today");
    AppError::internal()
}
