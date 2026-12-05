use crate::extract::Json;
use axum::extract::{Query, State};
use chrono::{Duration, NaiveDate};
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::error::AppError;
use crate::session::CurrentUser;
use crate::state::AppState;

#[derive(Debug, Deserialize)]
pub struct RangeQuery {
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
pub struct SummaryKpi {
    #[serde(rename = "totalIncome")]
    pub total_income: i64,
    #[serde(rename = "totalExpense")]
    pub total_expense: i64,
    pub net: i64,
    #[serde(rename = "savingsRate")]
    pub savings_rate: i64,
}

#[derive(Debug, Serialize, Clone)]
pub struct CategoryShare {
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    #[serde(rename = "categoryName")]
    pub category_name: String,
    #[serde(rename = "categoryArchived")]
    pub category_archived: bool,
    pub amount: i64,
    pub share: i64,
}

#[derive(Debug, Serialize)]
pub struct BudgetActualRow {
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    #[serde(rename = "categoryName")]
    pub category_name: String,
    #[serde(rename = "categoryArchived")]
    pub category_archived: bool,
    pub period: String,
    #[serde(rename = "budgetAmount")]
    pub budget_amount: i64,
    pub spent: i64,
    pub remaining: i64,
}

#[derive(Debug, Serialize)]
pub struct TrendPoint {
    pub date: NaiveDate,
    pub expense: i64,
}

#[derive(Debug, Serialize)]
pub struct SummaryResponse {
    pub from: NaiveDate,
    pub to: NaiveDate,
    pub kpi: SummaryKpi,
    #[serde(rename = "incomeBySource")]
    pub income_by_source: Vec<CategoryShare>,
    #[serde(rename = "expenseByCategory")]
    pub expense_by_category: Vec<CategoryShare>,
    #[serde(rename = "budgetVsActual")]
    pub budget_vs_actual: Vec<BudgetActualRow>,
    pub trend: Vec<TrendPoint>,
}

#[derive(Debug, Serialize)]
pub struct SummaryTableResponse {
    pub from: NaiveDate,
    pub to: NaiveDate,
    pub groups: Vec<TableGroup>,
    pub totals: TableTotals,
    pub truncated: bool,
}

#[derive(Debug, Serialize)]
pub struct TableGroup {
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    #[serde(rename = "categoryName")]
    pub category_name: String,
    #[serde(rename = "type")]
    pub r#type: String,
    pub rows: Vec<TableRow>,
    pub subtotal: i64,
    #[serde(rename = "budgetAmount")]
    pub budget_amount: Option<i64>,
    pub difference: Option<i64>,
}

#[derive(Debug, Serialize)]
pub struct TableRow {
    pub id: Uuid,
    pub date: NaiveDate,
    #[serde(rename = "type")]
    pub r#type: String,
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    #[serde(rename = "categoryName")]
    pub category_name: Option<String>,
    pub description: String,
    pub amount: i64,
}

#[derive(Debug, Serialize)]
pub struct TableTotals {
    pub income: i64,
    pub expense: i64,
    pub net: i64,
}

pub async fn summary_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<RangeQuery>,
) -> Result<Json<SummaryResponse>, AppError> {
    let (from, to) = resolve_range(&state.pool, user.id, q.from, q.to).await?;
    let (income, expense) = totals(&state.pool, user.id, from, to).await?;
    let net = income - expense;
    let savings_rate = if income > 0 {
        ((net as f64 / income as f64) * 100.0).round() as i64
    } else {
        0
    };
    Ok(Json(SummaryResponse {
        from,
        to,
        kpi: SummaryKpi {
            total_income: income,
            total_expense: expense,
            net,
            savings_rate,
        },
        income_by_source: shares(&state.pool, user.id, from, to, "income").await?,
        expense_by_category: shares(&state.pool, user.id, from, to, "expense").await?,
        budget_vs_actual: budget_rows(&state.pool, user.id, from, to).await?,
        trend: trend_rows(&state.pool, user.id, from, to).await?,
    }))
}

pub async fn summary_table_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(q): Query<RangeQuery>,
) -> Result<Json<SummaryTableResponse>, AppError> {
    let (from, to) = resolve_range(&state.pool, user.id, q.from, q.to).await?;
    let (income, expense) = totals(&state.pool, user.id, from, to).await?;
    Ok(Json(SummaryTableResponse {
        from,
        to,
        groups: table_groups(&state.pool, user.id, from, to).await?,
        totals: TableTotals {
            income,
            expense,
            net: income - expense,
        },
        truncated: false,
    }))
}

async fn resolve_range(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: Option<NaiveDate>,
    to: Option<NaiveDate>,
) -> Result<(NaiveDate, NaiveDate), AppError> {
    let tz: String = sqlx::query_scalar("SELECT timezone FROM users WHERE id=$1")
        .bind(user_id)
        .fetch_one(pool)
        .await
        .map_err(db_err)?;
    let today = tz
        .parse::<chrono_tz::Tz>()
        .map(|tz| chrono::Utc::now().with_timezone(&tz).date_naive())
        .unwrap_or_else(|_| chrono::Utc::now().date_naive());
    let from = from.unwrap_or(today - Duration::days(29));
    let to = to.unwrap_or(today);
    if from > to {
        return Err(AppError::bad_request(
            "INVALID_RANGE",
            "Tanggal from melebihi to",
        ));
    }
    Ok((from, to))
}

async fn totals(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<(i64, i64), AppError> {
    let row = sqlx::query(
        r#"SELECT
             COALESCE(SUM(CASE WHEN type='income'::tx_type THEN amount END),0)::bigint AS income,
             COALESCE(SUM(CASE WHEN type='expense'::tx_type THEN amount END),0)::bigint AS expense
           FROM transactions WHERE user_id=$1 AND closing_id IS NULL AND date >= $2 AND date <= $3"#,
    )
    .bind(user_id).bind(from).bind(to)
    .fetch_one(pool).await.map_err(db_err)?;
    Ok((row.get("income"), row.get("expense")))
}

async fn shares(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
    tx_type: &str,
) -> Result<Vec<CategoryShare>, AppError> {
    let rows = sqlx::query(
        r#"SELECT t.category_id, COALESCE(c.name,'Tanpa kategori') AS name, COALESCE(c.archived,false) AS archived,
                  COALESCE(SUM(t.amount),0)::bigint AS amount
             FROM transactions t
             LEFT JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
            WHERE t.user_id=$1 AND t.closing_id IS NULL AND t.type=$2::tx_type AND t.date >= $3 AND t.date <= $4
            GROUP BY t.category_id, c.name, c.archived
            ORDER BY amount DESC, name ASC"#,
    )
    .bind(user_id).bind(tx_type).bind(from).bind(to)
    .fetch_all(pool).await.map_err(db_err)?;
    let total: i64 = rows.iter().map(|r| r.get::<i64, _>("amount")).sum();
    Ok(rows
        .into_iter()
        .map(|r| {
            let amount: i64 = r.get("amount");
            CategoryShare {
                category_id: r.get("category_id"),
                category_name: r.get("name"),
                category_archived: r.get("archived"),
                amount,
                share: if total > 0 {
                    ((amount as f64 / total as f64) * 100.0).round() as i64
                } else {
                    0
                },
            }
        })
        .collect())
}

async fn budget_rows(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<Vec<BudgetActualRow>, AppError> {
    let rows = sqlx::query(
        r#"SELECT c.id, c.name, c.archived, b.period::text AS period, b.amount AS budget_amount,
                  COALESCE(SUM(t.amount),0)::bigint AS spent
             FROM budgets b
             JOIN categories c ON c.id=b.category_id AND c.user_id=b.user_id
             LEFT JOIN transactions t ON t.user_id=b.user_id AND t.category_id=b.category_id
              AND t.type='expense'::tx_type AND t.closing_id IS NULL AND t.date >= $2 AND t.date <= $3
            WHERE b.user_id=$1
            GROUP BY c.id,c.name,c.archived,b.period,b.amount
            ORDER BY c.name ASC"#,
    )
    .bind(user_id).bind(from).bind(to)
    .fetch_all(pool).await.map_err(db_err)?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let budget: i64 = r.get("budget_amount");
            let spent: i64 = r.get("spent");
            BudgetActualRow {
                category_id: Some(r.get("id")),
                category_name: r.get("name"),
                category_archived: r.get("archived"),
                period: r.get("period"),
                budget_amount: budget,
                spent,
                remaining: budget - spent,
            }
        })
        .collect())
}

async fn trend_rows(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<Vec<TrendPoint>, AppError> {
    let rows = sqlx::query(
        r#"SELECT d::date AS date, COALESCE(SUM(t.amount),0)::bigint AS expense
             FROM generate_series($2::date, $3::date, interval '1 day') d
             LEFT JOIN transactions t ON t.user_id=$1 AND t.type='expense'::tx_type AND t.closing_id IS NULL AND t.date=d::date
            GROUP BY d ORDER BY d"#,
    )
    .bind(user_id).bind(from).bind(to)
    .fetch_all(pool).await.map_err(db_err)?;
    Ok(rows
        .into_iter()
        .map(|r| TrendPoint {
            date: r.get("date"),
            expense: r.get("expense"),
        })
        .collect())
}

async fn table_groups(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<Vec<TableGroup>, AppError> {
    let rows = sqlx::query(
        r#"SELECT t.id,t.date,t.type::text AS type,t.category_id,c.name AS category_name,t.description,t.amount,b.amount AS budget_amount
             FROM transactions t
             LEFT JOIN categories c ON c.id=t.category_id AND c.user_id=t.user_id
             LEFT JOIN budgets b ON b.user_id=t.user_id AND b.category_id=t.category_id
            WHERE t.user_id=$1 AND t.closing_id IS NULL AND t.date >= $2 AND t.date <= $3
            ORDER BY t.type, c.name NULLS LAST, t.date DESC, t.id DESC"#,
    )
    .bind(user_id).bind(from).bind(to)
    .fetch_all(pool).await.map_err(db_err)?;

    use std::collections::BTreeMap;
    let mut map: BTreeMap<(String, Option<Uuid>, String), TableGroup> = BTreeMap::new();
    for r in rows {
        let tx_type: String = r.get("type");
        let cat_id: Option<Uuid> = r.get("category_id");
        let cat_name: String = r
            .get::<Option<String>, _>("category_name")
            .unwrap_or_else(|| "Tanpa kategori".to_string());
        let key = (tx_type.clone(), cat_id, cat_name.clone());
        let g = map.entry(key).or_insert_with(|| TableGroup {
            category_id: cat_id,
            category_name: cat_name.clone(),
            r#type: tx_type.clone(),
            rows: vec![],
            subtotal: 0,
            budget_amount: r.get::<Option<i64>, _>("budget_amount"),
            difference: None,
        });
        let amount: i64 = r.get("amount");
        g.subtotal += amount;
        g.rows.push(TableRow {
            id: r.get("id"),
            date: r.get("date"),
            r#type: tx_type,
            category_id: cat_id,
            category_name: r.get("category_name"),
            description: r.get("description"),
            amount,
        });
    }
    let mut groups: Vec<TableGroup> = map.into_values().collect();
    for g in &mut groups {
        if let Some(b) = g.budget_amount {
            g.difference = Some(b - g.subtotal);
        }
    }
    Ok(groups)
}

fn db_err(e: sqlx::Error) -> AppError {
    tracing::error!(%e, "db error summary");
    AppError::internal()
}
