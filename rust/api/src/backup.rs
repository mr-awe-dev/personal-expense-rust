use axum::body::Bytes;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Postgres, Row, Transaction};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::error::AppError;
use crate::extract::Json;
use crate::session::CurrentUser;
use crate::state::AppState;

const SUPPORTED_VERSION: i32 = 1;
const MAX_BODY_BYTES: usize = 10 * 1024 * 1024;

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupFile {
    pub version: i32,
    #[serde(rename = "exportedAt")]
    pub exported_at: DateTime<Utc>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user: Option<BackupProfile>,
    #[serde(default)]
    pub categories: Vec<BackupCategory>,
    #[serde(default)]
    pub transactions: Vec<BackupTransaction>,
    #[serde(default)]
    pub budgets: Vec<BackupBudget>,
    #[serde(default)]
    pub closings: Vec<BackupClosing>,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupProfile {
    #[serde(rename = "displayName", skip_serializing_if = "Option::is_none")]
    pub display_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timezone: Option<String>,
    #[serde(rename = "dailyLimit", skip_serializing_if = "Option::is_none")]
    pub daily_limit: Option<i64>,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupCategory {
    #[serde(default)]
    pub id: Option<Uuid>,
    #[serde(rename = "type", default)]
    pub r#type: Option<String>,
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub archived: Option<bool>,
    #[serde(rename = "createdAt", default)]
    pub created_at: Option<DateTime<Utc>>,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: Option<DateTime<Utc>>,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupTransaction {
    #[serde(default)]
    pub id: Option<Uuid>,
    #[serde(default)]
    pub date: Option<NaiveDate>,
    #[serde(rename = "type", default)]
    pub r#type: Option<String>,
    #[serde(rename = "categoryId", default)]
    pub category_id: Option<Uuid>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub amount: Option<i64>,
    #[serde(rename = "closingId", default)]
    pub closing_id: Option<Uuid>,
    #[serde(rename = "createdAt", default)]
    pub created_at: Option<DateTime<Utc>>,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: Option<DateTime<Utc>>,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupBudget {
    #[serde(default)]
    pub id: Option<Uuid>,
    #[serde(rename = "categoryId", default)]
    pub category_id: Option<Uuid>,
    #[serde(default)]
    pub period: Option<String>,
    #[serde(default)]
    pub amount: Option<i64>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(rename = "createdAt", default)]
    pub created_at: Option<DateTime<Utc>>,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: Option<DateTime<Utc>>,
}
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct BackupClosing {
    #[serde(default)]
    pub id: Option<Uuid>,
    #[serde(rename = "periodStart", default)]
    pub period_start: Option<NaiveDate>,
    #[serde(rename = "periodEnd", default)]
    pub period_end: Option<NaiveDate>,
    #[serde(rename = "totalIncome", default)]
    pub total_income: Option<i64>,
    #[serde(rename = "totalExpense", default)]
    pub total_expense: Option<i64>,
    #[serde(default)]
    pub net: Option<i64>,
    #[serde(rename = "txCount", default)]
    pub tx_count: Option<i32>,
    #[serde(rename = "fileName", default)]
    pub file_name: Option<String>,
    #[serde(rename = "closedAt", default)]
    pub closed_at: Option<DateTime<Utc>>,
}
#[derive(Debug, Serialize)]
pub struct ImportResult {
    pub categories: i32,
    pub transactions: i32,
    pub budgets: i32,
    pub closings: i32,
}

pub async fn export_backup_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Response, AppError> {
    let profile =
        sqlx::query("SELECT display_name, timezone, daily_limit FROM users WHERE id = $1")
            .bind(user.id)
            .fetch_optional(&state.pool)
            .await
            .map_err(db_err)?
            .ok_or_else(|| AppError::not_found("Pengguna tidak ditemukan"))?;
    let display_name: Option<String> = profile.get("display_name");
    let timezone: Option<String> = profile.get("timezone");
    let daily_limit: Option<i64> = profile.get("daily_limit");
    let categories = sqlx::query(r#"SELECT id, type::text AS type, name, archived, created_at, updated_at FROM categories WHERE user_id=$1 ORDER BY created_at ASC, id ASC"#)
        .bind(user.id).fetch_all(&state.pool).await.map_err(db_err)?.into_iter().map(|r| BackupCategory { id:Some(r.get("id")), r#type:Some(r.get("type")), name:Some(r.get("name")), archived:Some(r.get("archived")), created_at:Some(r.get("created_at")), updated_at:Some(r.get("updated_at")) }).collect();
    let transactions = sqlx::query(r#"SELECT id,date,type::text AS type,category_id,description,amount,closing_id,created_at,updated_at FROM transactions WHERE user_id=$1 ORDER BY created_at ASC, id ASC"#)
        .bind(user.id).fetch_all(&state.pool).await.map_err(db_err)?.into_iter().map(|r| BackupTransaction { id:Some(r.get("id")), date:Some(r.get("date")), r#type:Some(r.get("type")), category_id:r.get("category_id"), description:Some(r.get("description")), amount:Some(r.get("amount")), closing_id:r.get("closing_id"), created_at:Some(r.get("created_at")), updated_at:Some(r.get("updated_at")) }).collect();
    let budgets = sqlx::query(r#"SELECT id,category_id,period::text AS period,amount,description,created_at,updated_at FROM budgets WHERE user_id=$1 ORDER BY created_at ASC, id ASC"#)
        .bind(user.id).fetch_all(&state.pool).await.map_err(db_err)?.into_iter().map(|r| BackupBudget { id:Some(r.get("id")), category_id:Some(r.get("category_id")), period:Some(r.get("period")), amount:Some(r.get("amount")), description:Some(r.get("description")), created_at:Some(r.get("created_at")), updated_at:Some(r.get("updated_at")) }).collect();
    let closings = sqlx::query(r#"SELECT id,period_start,period_end,total_income,total_expense,net,tx_count,file_name,closed_at FROM closings WHERE user_id=$1 ORDER BY closed_at ASC, id ASC"#)
        .bind(user.id).fetch_all(&state.pool).await.map_err(db_err)?.into_iter().map(|r| BackupClosing { id:Some(r.get("id")), period_start:Some(r.get("period_start")), period_end:Some(r.get("period_end")), total_income:Some(r.get("total_income")), total_expense:Some(r.get("total_expense")), net:Some(r.get("net")), tx_count:Some(r.get("tx_count")), file_name:Some(r.get("file_name")), closed_at:Some(r.get("closed_at")) }).collect();
    let exported_at = Utc::now();
    let file = BackupFile {
        version: 1,
        exported_at,
        user: Some(BackupProfile {
            display_name,
            timezone,
            daily_limit,
        }),
        categories,
        transactions,
        budgets,
        closings,
    };
    let body = serde_json::to_vec(&file).map_err(|e| {
        tracing::error!(%e, "serialize backup");
        AppError::internal()
    })?;
    let file_name = format!("backup_{}.json", exported_at.format("%Y%m%d"));
    let mut response = (StatusCode::OK, body).into_response();
    response
        .headers_mut()
        .insert(header::CONTENT_TYPE, "application/json".parse().unwrap());
    let cd = format!("attachment; filename=\"{file_name}\"; filename*=UTF-8''{file_name}");
    response
        .headers_mut()
        .insert(header::CONTENT_DISPOSITION, cd.parse().unwrap());
    Ok(response)
}

pub async fn import_backup_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    headers: HeaderMap,
    body: Bytes,
) -> Result<Json<ImportResult>, AppError> {
    let content_length = headers
        .get(header::CONTENT_LENGTH)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.parse::<usize>().ok());
    if content_length.map(|n| n > MAX_BODY_BYTES).unwrap_or(false) || body.len() > MAX_BODY_BYTES {
        return Err(AppError::payload_too_large_with_message(
            "Ukuran berkas backup melebihi 10 MB",
        ));
    }
    let file: BackupFile = serde_json::from_slice(&body)
        .map_err(|_| AppError::malformed_with_message("Permintaan tidak dapat dibaca"))?;
    import_file(&state.pool, user.id, file).await.map(Json)
}

#[derive(Clone, Copy)]
struct CatRef {
    id: Uuid,
    r#type: &'static str,
}
struct ImportState {
    categories_by_id: HashMap<Uuid, CatRef>,
    closing_ids: HashSet<Uuid>,
    category_count: i32,
    transaction_count: i32,
    budget_count: i32,
    closing_count: i32,
}
impl ImportState {
    fn new() -> Self {
        Self {
            categories_by_id: HashMap::new(),
            closing_ids: HashSet::new(),
            category_count: 0,
            transaction_count: 0,
            budget_count: 0,
            closing_count: 0,
        }
    }
}

async fn import_file(
    pool: &PgPool,
    user_id: Uuid,
    file: BackupFile,
) -> Result<ImportResult, AppError> {
    if file.version != SUPPORTED_VERSION {
        return Err(AppError::unprocessable(format!(
            "Format backup tidak didukung (versi {})",
            file.version
        )));
    }
    let mut tx = pool.begin().await.map_err(db_err)?;
    let preexisting_categories = load_category_refs(&mut tx, user_id).await?;
    let preexisting_closings = load_owned_closing_ids(&mut tx, user_id).await?;
    let mut state = ImportState::new();
    apply_profile(&mut tx, user_id, file.user.as_ref()).await?;
    import_categories(&mut tx, user_id, &file.categories, &mut state).await?;
    import_closings(&mut tx, user_id, &file.closings, &mut state).await?;
    import_budgets(
        &mut tx,
        user_id,
        &file.budgets,
        &mut state,
        &preexisting_categories,
    )
    .await?;
    import_transactions(
        &mut tx,
        user_id,
        &file.transactions,
        &mut state,
        &preexisting_categories,
        &preexisting_closings,
    )
    .await?;
    tx.commit().await.map_err(db_err)?;
    Ok(ImportResult {
        categories: state.category_count,
        transactions: state.transaction_count,
        budgets: state.budget_count,
        closings: state.closing_count,
    })
}

fn norm_tx_type(s: &str) -> &'static str {
    if s.eq_ignore_ascii_case("income") {
        "income"
    } else {
        "expense"
    }
}
fn name_key_fn(name: &str) -> String {
    name.trim().to_lowercase()
}
fn type_label(value: Option<&str>, ctx: &str) -> Result<String, AppError> {
    let Some(v) = value else {
        return Err(AppError::unprocessable(format!("{ctx} wajib ada")));
    };
    let l = v.trim().to_lowercase();
    if l.is_empty() {
        return Err(AppError::unprocessable(format!("{ctx} wajib ada")));
    }
    Ok(l)
}
fn parse_tx_type(label: &str, ctx: &str) -> Result<&'static str, AppError> {
    match label {
        "income" => Ok("income"),
        "expense" => Ok("expense"),
        _ => Err(AppError::unprocessable(ctx.to_string())),
    }
}
fn instant_or_now(v: Option<DateTime<Utc>>) -> DateTime<Utc> {
    v.unwrap_or_else(Utc::now)
}
fn ts(v: DateTime<Utc>) -> DateTime<Utc> {
    v
}

async fn load_category_refs(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
) -> Result<HashMap<Uuid, CatRef>, AppError> {
    let rows = sqlx::query("select id, type::text as type from categories where user_id = $1")
        .bind(user_id)
        .fetch_all(&mut **tx)
        .await
        .map_err(db_err)?;
    let mut refs = HashMap::new();
    for r in rows {
        let id: Uuid = r.get("id");
        let t: String = r.get("type");
        refs.insert(
            id,
            CatRef {
                id,
                r#type: norm_tx_type(&t),
            },
        );
    }
    Ok(refs)
}
async fn load_owned_closing_ids(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
) -> Result<HashSet<Uuid>, AppError> {
    let rows = sqlx::query("select id from closings where user_id = $1")
        .bind(user_id)
        .fetch_all(&mut **tx)
        .await
        .map_err(db_err)?;
    Ok(rows.into_iter().map(|r| r.get::<Uuid, _>("id")).collect())
}
async fn apply_profile(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    profile: Option<&BackupProfile>,
) -> Result<(), AppError> {
    let Some(profile) = profile else {
        return Ok(());
    };
    if let Some(v) = &profile.display_name {
        sqlx::query("update users set display_name = $1 where id = $2")
            .bind(v.trim())
            .bind(user_id)
            .execute(&mut **tx)
            .await
            .map_err(db_err)?;
    }
    if let Some(v) = &profile.timezone {
        sqlx::query("update users set timezone = $1 where id = $2")
            .bind(v.trim())
            .bind(user_id)
            .execute(&mut **tx)
            .await
            .map_err(db_err)?;
    }
    if let Some(v) = profile.daily_limit {
        sqlx::query("update users set daily_limit = $1 where id = $2")
            .bind(v)
            .bind(user_id)
            .execute(&mut **tx)
            .await
            .map_err(db_err)?;
    }
    Ok(())
}
async fn import_categories(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    rows: &[BackupCategory],
    state: &mut ImportState,
) -> Result<(), AppError> {
    let mut types_by_id: HashMap<Uuid, &'static str> = HashMap::new();
    let mut id_by_type_and_key: HashMap<String, Uuid> = HashMap::new();
    let existing =
        sqlx::query("select id, type::text as type, name_key from categories where user_id = $1")
            .bind(user_id)
            .fetch_all(&mut **tx)
            .await
            .map_err(db_err)?;
    for r in existing {
        let id: Uuid = r.get("id");
        let t = norm_tx_type(r.get::<String, _>("type").as_str());
        let nk: String = r.get("name_key");
        types_by_id.insert(id, t);
        id_by_type_and_key.insert(format!("{t}|{nk}"), id);
    }
    for row in rows {
        let imported_id = row
            .id
            .ok_or_else(|| AppError::unprocessable("Kategori backup tidak valid: id wajib ada"))?;
        let type_label = type_label(row.r#type.as_deref(), "Kategori backup tidak valid: tipe")?;
        let tx_type = parse_tx_type(&type_label, "Kategori backup tidak valid: tipe")?;
        let mut name = row.name.as_deref().unwrap_or("Kategori").trim().to_string();
        if name.is_empty() {
            name = "Kategori".to_string();
        }
        let name_key = name_key_fn(&name);
        let archived = row.archived.unwrap_or(false);
        let key = format!("{type_label}|{name_key}");
        if let Some(existing_id) = id_by_type_and_key.get(&key).copied() {
            let existing_type = types_by_id.get(&existing_id).copied().unwrap_or(tx_type);
            state.categories_by_id.insert(
                imported_id,
                CatRef {
                    id: existing_id,
                    r#type: existing_type,
                },
            );
            continue;
        }
        if let std::collections::hash_map::Entry::Vacant(e) = types_by_id.entry(imported_id) {
            sqlx::query("insert into categories (id, user_id, type, name, name_key, archived, created_at, updated_at) values ($1,$2,cast($3 as tx_type),$4,$5,$6,$7,$8)")
                .bind(imported_id).bind(user_id).bind(&type_label).bind(&name).bind(&name_key).bind(archived)
                .bind(ts(instant_or_now(row.created_at))).bind(ts(instant_or_now(row.updated_at))).execute(&mut **tx).await.map_err(db_err)?;
            state.categories_by_id.insert(
                imported_id,
                CatRef {
                    id: imported_id,
                    r#type: tx_type,
                },
            );
            e.insert(tx_type);
        } else {
            sqlx::query("update categories set name=$1, name_key=$2, archived=$3, updated_at=now() where id=$4 and user_id=$5")
                .bind(&name).bind(&name_key).bind(archived).bind(imported_id).bind(user_id).execute(&mut **tx).await.map_err(db_err)?;
            state.categories_by_id.insert(
                imported_id,
                CatRef {
                    id: imported_id,
                    r#type: tx_type,
                },
            );
        }
        id_by_type_and_key.insert(key, state.categories_by_id.get(&imported_id).unwrap().id);
        state.category_count += 1;
    }
    Ok(())
}
async fn import_closings(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    rows: &[BackupClosing],
    state: &mut ImportState,
) -> Result<(), AppError> {
    let mut owned: HashSet<Uuid> = sqlx::query("select id from closings where user_id = $1")
        .bind(user_id)
        .fetch_all(&mut **tx)
        .await
        .map_err(db_err)?
        .into_iter()
        .map(|r| r.get::<Uuid, _>("id"))
        .collect();
    for row in rows {
        let id = row
            .id
            .ok_or_else(|| AppError::unprocessable("Arsip backup tidak valid: id wajib ada"))?;
        let (Some(ps), Some(pe)) = (row.period_start, row.period_end) else {
            return Err(AppError::unprocessable("Arsip backup tidak valid: periode"));
        };
        if pe < ps {
            return Err(AppError::unprocessable("Arsip backup tidak valid: periode"));
        }
        let Some(file_name) = row.file_name.as_ref().filter(|s| !s.trim().is_empty()) else {
            return Err(AppError::unprocessable(
                "Arsip backup tidak valid: file_name",
            ));
        };
        if owned.contains(&id) {
            sqlx::query("update closings set period_start=$1,period_end=$2,total_income=$3,total_expense=$4,net=$5,tx_count=$6,file_name=$7,closed_at=$8 where id=$9 and user_id=$10")
                .bind(ps).bind(pe).bind(row.total_income.unwrap_or(0)).bind(row.total_expense.unwrap_or(0)).bind(row.net.unwrap_or(0)).bind(row.tx_count.unwrap_or(0)).bind(file_name).bind(ts(instant_or_now(row.closed_at))).bind(id).bind(user_id).execute(&mut **tx).await.map_err(db_err)?;
        } else {
            let clash: i64 = sqlx::query_scalar("select count(*) from closings where id = $1")
                .bind(id)
                .fetch_one(&mut **tx)
                .await
                .map_err(db_err)?;
            if clash > 0 {
                return Err(AppError::unprocessable(
                    "Backup tidak valid: ID arsip sudah dipakai data lain",
                ));
            }
            sqlx::query("insert into closings (id,user_id,period_start,period_end,total_income,total_expense,net,tx_count,file_name,closed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)")
                .bind(id).bind(user_id).bind(ps).bind(pe).bind(row.total_income.unwrap_or(0)).bind(row.total_expense.unwrap_or(0)).bind(row.net.unwrap_or(0)).bind(row.tx_count.unwrap_or(0)).bind(file_name).bind(ts(instant_or_now(row.closed_at))).execute(&mut **tx).await.map_err(db_err)?;
            owned.insert(id);
        }
        state.closing_ids.insert(id);
        state.closing_count += 1;
    }
    Ok(())
}
fn resolve_category(
    category_id: Uuid,
    state: &ImportState,
    preexisting: &HashMap<Uuid, CatRef>,
    what: &str,
) -> Result<CatRef, AppError> {
    state
        .categories_by_id
        .get(&category_id)
        .copied()
        .or_else(|| preexisting.get(&category_id).copied())
        .ok_or_else(|| AppError::unprocessable(format!("{what} merujuk kategori yang tidak ada")))
}
async fn import_budgets(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    rows: &[BackupBudget],
    state: &mut ImportState,
    preexisting_categories: &HashMap<Uuid, CatRef>,
) -> Result<(), AppError> {
    let mut budget_id_by_category: HashMap<Uuid, Uuid> = HashMap::new();
    let existing = sqlx::query("select id, category_id from budgets where user_id = $1")
        .bind(user_id)
        .fetch_all(&mut **tx)
        .await
        .map_err(db_err)?;
    for r in existing {
        budget_id_by_category.insert(r.get("category_id"), r.get("id"));
    }
    for row in rows {
        let period_label = type_label(row.period.as_deref(), "Budget backup tidak valid: period")?;
        if period_label != "daily" && period_label != "monthly" {
            return Err(AppError::unprocessable("Budget backup tidak valid: period"));
        }
        let amount = row.amount.unwrap_or(0);
        if amount < 0 {
            return Err(AppError::unprocessable("Budget backup tidak valid: amount"));
        }
        let Some(cat_id_raw) = row.category_id else {
            return Err(AppError::unprocessable(
                "Budget merujuk kategori yang tidak ada",
            ));
        };
        let category_id = resolve_category(cat_id_raw, state, preexisting_categories, "Budget")?.id;
        let description = row.description.as_deref().unwrap_or("").trim().to_string();
        if let Some(by_category) = budget_id_by_category.get(&category_id).copied() {
            sqlx::query("update budgets set period=cast($1 as budget_period), amount=$2, description=$3, updated_at=now() where id=$4 and user_id=$5")
                .bind(&period_label).bind(amount).bind(&description).bind(by_category).bind(user_id).execute(&mut **tx).await.map_err(db_err)?;
            state.budget_count += 1;
            continue;
        }
        let id = row
            .id
            .ok_or_else(|| AppError::unprocessable("Budget backup tidak valid: id wajib ada"))?;
        let owned_by_id: i64 =
            sqlx::query_scalar("select count(*) from budgets where id=$1 and user_id=$2")
                .bind(id)
                .bind(user_id)
                .fetch_one(&mut **tx)
                .await
                .map_err(db_err)?;
        if owned_by_id > 0 {
            sqlx::query("update budgets set category_id=$1, period=cast($2 as budget_period), amount=$3, description=$4, updated_at=now() where id=$5 and user_id=$6")
                .bind(category_id).bind(&period_label).bind(amount).bind(&description).bind(id).bind(user_id).execute(&mut **tx).await.map_err(db_err)?;
        } else {
            let clash: i64 = sqlx::query_scalar("select count(*) from budgets where id=$1")
                .bind(id)
                .fetch_one(&mut **tx)
                .await
                .map_err(db_err)?;
            if clash > 0 {
                return Err(AppError::unprocessable(
                    "Backup tidak valid: ID budget sudah dipakai data lain",
                ));
            }
            sqlx::query("insert into budgets (id,user_id,category_id,period,amount,description,created_at,updated_at) values ($1,$2,$3,cast($4 as budget_period),$5,$6,$7,$8)")
                .bind(id).bind(user_id).bind(category_id).bind(&period_label).bind(amount).bind(&description).bind(ts(instant_or_now(row.created_at))).bind(ts(instant_or_now(row.updated_at))).execute(&mut **tx).await.map_err(db_err)?;
        }
        budget_id_by_category.insert(category_id, id);
        state.budget_count += 1;
    }
    Ok(())
}
async fn import_transactions(
    tx: &mut Transaction<'_, Postgres>,
    user_id: Uuid,
    rows: &[BackupTransaction],
    state: &mut ImportState,
    preexisting_categories: &HashMap<Uuid, CatRef>,
    preexisting_closings: &HashSet<Uuid>,
) -> Result<(), AppError> {
    for row in rows {
        let id = row
            .id
            .ok_or_else(|| AppError::unprocessable("Transaksi backup tidak valid: id wajib ada"))?;
        let date = row
            .date
            .ok_or_else(|| AppError::unprocessable("Transaksi backup tidak valid: tanggal"))?;
        let type_label = type_label(row.r#type.as_deref(), "Transaksi backup tidak valid: tipe")?;
        let tx_type = parse_tx_type(&type_label, "Transaksi backup tidak valid: tipe")?;
        let amount = row.amount.unwrap_or(0);
        if amount <= 0 {
            return Err(AppError::unprocessable(
                "Transaksi backup tidak valid: amount",
            ));
        }
        let mut category_id = None;
        if let Some(raw_cat) = row.category_id {
            let cat = resolve_category(raw_cat, state, preexisting_categories, "Transaksi")?;
            if cat.r#type != tx_type {
                return Err(AppError::unprocessable(
                    "Transaksi backup tidak valid: tipe kategori tidak sesuai",
                ));
            }
            category_id = Some(cat.id);
        }
        let mut closing_id = None;
        if let Some(cid) = row.closing_id {
            if !state.closing_ids.contains(&cid) && !preexisting_closings.contains(&cid) {
                return Err(AppError::unprocessable(
                    "Transaksi merujuk arsip yang tidak ada",
                ));
            }
            closing_id = Some(cid);
        }
        let description = row.description.as_deref().unwrap_or("").trim().to_string();
        let saved: Option<Uuid> = sqlx::query_scalar(
            "insert into transactions (id,user_id,date,type,category_id,description,amount,closing_id,created_at,updated_at) values ($1,$2,$3,cast($4 as tx_type),$5,$6,$7,$8,$9,$10) \
             on conflict (id) do update set date=excluded.date,type=excluded.type,category_id=excluded.category_id,description=excluded.description,amount=excluded.amount,closing_id=excluded.closing_id,created_at=excluded.created_at,updated_at=excluded.updated_at \
             where transactions.user_id=$2 returning id")
            .bind(id).bind(user_id).bind(date).bind(&type_label).bind(category_id).bind(&description).bind(amount).bind(closing_id)
            .bind(ts(instant_or_now(row.created_at))).bind(ts(instant_or_now(row.updated_at)))
            .fetch_optional(&mut **tx).await.map_err(db_err)?;
        if saved.is_none() {
            return Err(AppError::unprocessable(
                "Backup tidak valid: ID transaksi sudah dipakai data lain",
            ));
        }
        state.transaction_count += 1;
    }
    Ok(())
}

fn db_err(e: sqlx::Error) -> AppError {
    tracing::error!(%e, "db error backup");
    AppError::internal()
}
