use crate::error::{AppError, FieldError};
use crate::extract::Json;
use crate::extract::{Path, Query};
use crate::session::CurrentUser;
use crate::state::AppState;
use axum::extract::State;
use axum::http::StatusCode;
use chrono::{DateTime, NaiveDate, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};
use sqlx::postgres::PgRow;
use sqlx::{FromRow, PgPool, Postgres, QueryBuilder, Row};
use uuid::Uuid;

/// TxType enum matching the Java tx_type constraint (expense/income or null when category_id set).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize, sqlx::Type)]
#[serde(rename_all = "UPPERCASE")]
#[sqlx(type_name = "tx_type", rename_all = "lowercase")]
pub enum TxType {
    Expense,
    Income,
}

impl TxType {
    /// Nilai enum Postgres (`tx_type` memakai huruf kecil).
    pub fn as_db_str(&self) -> &'static str {
        match self {
            TxType::Expense => "expense",
            TxType::Income => "income",
        }
    }
}

/// Transaction domain object mapping to the `transactions` table.
#[derive(Debug, Clone, Serialize)]
pub struct Transaction {
    pub id: Uuid,
    pub user_id: Uuid,
    pub date: NaiveDate,
    pub r#type: TxType,
    pub category_id: Option<Uuid>,
    pub description: String,
    pub amount: i64,
    pub closing_id: Option<Uuid>,
    pub created_at: chrono::DateTime<Utc>,
    pub updated_at: chrono::DateTime<Utc>,
}

impl<'a> FromRow<'a, PgRow> for Transaction {
    fn from_row(row: &'a PgRow) -> Result<Self, sqlx::Error> {
        Ok(Transaction {
            id: row.get("id"),
            user_id: row.get("user_id"),
            date: row.get("date"),
            r#type: row.get("type"),
            category_id: row.get("category_id"),
            description: row.get("description"),
            amount: row.get("amount"),
            closing_id: row.get("closing_id"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        })
    }
}

impl std::fmt::Display for TxType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let s = self.as_db_str();
        write!(f, "{s}")
    }
}

/// Request body for creating/updating a transaction.
#[derive(Debug, Deserialize)]
pub struct UpsertTransactionRequest {
    pub date: String,
    pub r#type: TxType,
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    pub description: String,
    pub amount: i64,
}

/// Partial update request for a transaction.
#[derive(Debug, Deserialize)]
pub struct UpdateTransactionRequest {
    pub date: Option<String>,
    pub r#type: Option<TxType>,
    #[serde(rename = "categoryId")]
    pub category_id: Option<Option<Uuid>>,
    pub description: Option<String>,
    pub amount: Option<i64>,
}

/// Respons transaksi sesuai skema `Transaction` di `docs/openapi.json`.
#[derive(Debug, Clone, Serialize)]
pub struct TransactionResponse {
    pub id: Uuid,
    pub date: NaiveDate,
    #[serde(rename = "type")]
    pub r#type: TxType,
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    #[serde(rename = "categoryName")]
    pub category_name: Option<String>,
    pub description: String,
    pub amount: i64,
    #[serde(rename = "createdAt")]
    pub created_at: DateTime<Utc>,
    #[serde(rename = "updatedAt")]
    pub updated_at: DateTime<Utc>,
}

/// Total pemasukan/pengeluaran sesuai filter; `net = income - expense`.
#[derive(Debug, Clone, Serialize)]
pub struct TransactionTotals {
    pub income: i64,
    pub expense: i64,
    pub net: i64,
}

/// Halaman transaksi dengan keyset pagination.
#[derive(Debug, Serialize)]
pub struct TransactionPage {
    pub items: Vec<TransactionResponse>,
    #[serde(rename = "nextCursor")]
    pub next_cursor: Option<String>,
    pub totals: TransactionTotals,
}

/// Parameter query `GET /api/v1/transactions`.
#[derive(Debug, Deserialize)]
pub struct ListParams {
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
    #[serde(rename = "type")]
    pub r#type: Option<TxType>,
    #[serde(rename = "categoryId")]
    pub category_id: Option<Uuid>,
    pub q: Option<String>,
    pub sort: Option<String>,
    pub cursor: Option<String>,
    pub limit: Option<i64>,
}

#[derive(Debug, Clone)]
struct Filter {
    from: Option<NaiveDate>,
    to: Option<NaiveDate>,
    r#type: Option<TxType>,
    category_id: Option<Uuid>,
    q: Option<String>,
}

impl Filter {
    fn from_params(params: &ListParams) -> Self {
        Self {
            from: params.from,
            to: params.to,
            r#type: params.r#type.clone(),
            category_id: params.category_id,
            q: params
                .q
                .as_deref()
                .map(str::trim)
                .filter(|q| !q.is_empty())
                .map(str::to_string),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Sort {
    DateDesc,
    DateAsc,
    AmountDesc,
    AmountAsc,
    CategoryAsc,
    CategoryDesc,
}

impl Sort {
    fn parse(raw: Option<&str>) -> Result<Self, AppError> {
        let value = raw.unwrap_or("DATE_DESC").trim().to_ascii_uppercase();
        match value.as_str() {
            "DATE_DESC" => Ok(Sort::DateDesc),
            "DATE_ASC" => Ok(Sort::DateAsc),
            "AMOUNT_DESC" => Ok(Sort::AmountDesc),
            "AMOUNT_ASC" => Ok(Sort::AmountAsc),
            "CATEGORY_ASC" => Ok(Sort::CategoryAsc),
            "CATEGORY_DESC" => Ok(Sort::CategoryDesc),
            _ => Err(AppError::bad_request("INVALID_SORT", "Sort tidak valid")),
        }
    }

    fn order_by(self) -> &'static str {
        match self {
            Sort::DateDesc => "t.date desc, t.created_at desc, t.id desc",
            Sort::DateAsc => "t.date asc, t.created_at asc, t.id asc",
            Sort::AmountDesc => "t.amount desc, t.id desc",
            Sort::AmountAsc => "t.amount asc, t.id asc",
            Sort::CategoryAsc => "coalesce(c.name, '') asc, t.id asc",
            Sort::CategoryDesc => "coalesce(c.name, '') desc, t.id desc",
        }
    }
}

const B64URL: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

fn encode_cursor(parts: &[&str]) -> String {
    let plain = parts.join("|");
    let bytes = plain.as_bytes();
    let mut out = String::with_capacity((bytes.len() * 4).div_ceil(3));
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = chunk.get(1).copied().unwrap_or(0) as u32;
        let b2 = chunk.get(2).copied().unwrap_or(0) as u32;
        let packed = (b0 << 16) | (b1 << 8) | b2;
        out.push(B64URL[((packed >> 18) & 63) as usize] as char);
        out.push(B64URL[((packed >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(B64URL[((packed >> 6) & 63) as usize] as char);
        }
        if chunk.len() > 2 {
            out.push(B64URL[(packed & 63) as usize] as char);
        }
    }
    out
}

fn decode_cursor(cursor: &str) -> Option<String> {
    let trimmed = cursor.trim_end_matches('=');
    if trimmed.len() % 4 == 1 {
        return None;
    }
    let mut values = Vec::with_capacity(trimmed.len());
    for byte in trimmed.bytes() {
        let index = B64URL.iter().position(|&c| c == byte)? as u8;
        values.push(index);
    }
    let mut bytes = Vec::with_capacity(trimmed.len() * 3 / 4);
    for chunk in values.chunks(4) {
        let packed = match chunk.len() {
            4 => {
                ((chunk[0] as u32) << 18)
                    | ((chunk[1] as u32) << 12)
                    | ((chunk[2] as u32) << 6)
                    | chunk[3] as u32
            }
            3 => ((chunk[0] as u32) << 18) | ((chunk[1] as u32) << 12) | ((chunk[2] as u32) << 6),
            2 => ((chunk[0] as u32) << 18) | ((chunk[1] as u32) << 12),
            _ => return None,
        };
        bytes.push((packed >> 16) as u8);
        if chunk.len() > 2 {
            bytes.push((packed >> 8) as u8);
        }
        if chunk.len() > 3 {
            bytes.push(packed as u8);
        }
    }
    String::from_utf8(bytes).ok()
}

#[derive(Debug, Clone)]
enum Cursor {
    Date {
        date: NaiveDate,
        time: DateTime<Utc>,
        id: Uuid,
    },
    Amount {
        amount: i64,
        id: Uuid,
    },
    Category {
        name: String,
        id: Uuid,
    },
}

fn bad_cursor() -> AppError {
    AppError::bad_request("INVALID_CURSOR", "Cursor tidak valid")
}

fn parse_keyset(cursor: &str, sort: Sort) -> Result<Cursor, AppError> {
    let plain = decode_cursor(cursor).ok_or_else(bad_cursor)?;
    let parts: Vec<&str> = plain.split('|').collect();
    match sort {
        Sort::DateDesc | Sort::DateAsc => {
            if parts.len() != 3 {
                return Err(bad_cursor());
            }
            let date = NaiveDate::parse_from_str(parts[0], "%Y-%m-%d").map_err(|_| bad_cursor())?;
            let time = DateTime::parse_from_rfc3339(parts[1])
                .map(|value| value.with_timezone(&Utc))
                .map_err(|_| bad_cursor())?;
            let id = Uuid::parse_str(parts[2]).map_err(|_| bad_cursor())?;
            Ok(Cursor::Date { date, time, id })
        }
        Sort::AmountDesc | Sort::AmountAsc => {
            if parts.len() != 2 {
                return Err(bad_cursor());
            }
            let amount = parts[0].parse::<i64>().map_err(|_| bad_cursor())?;
            let id = Uuid::parse_str(parts[1]).map_err(|_| bad_cursor())?;
            Ok(Cursor::Amount { amount, id })
        }
        Sort::CategoryAsc | Sort::CategoryDesc => {
            if parts.len() != 2 {
                return Err(bad_cursor());
            }
            let id = Uuid::parse_str(parts[1]).map_err(|_| bad_cursor())?;
            Ok(Cursor::Category {
                name: parts[0].to_string(),
                id,
            })
        }
    }
}

fn escape_like(value: &str) -> String {
    value
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_")
}

fn push_filters(qb: &mut QueryBuilder<'_, Postgres>, filter: &Filter) {
    if let Some(from) = filter.from {
        qb.push(" and t.date >= ").push_bind(from);
    }
    if let Some(to) = filter.to {
        qb.push(" and t.date <= ").push_bind(to);
    }
    if let Some(r#type) = &filter.r#type {
        qb.push(" and t.type::text = ")
            .push_bind(r#type.as_db_str().to_string());
    }
    if let Some(category_id) = filter.category_id {
        qb.push(" and t.category_id = ").push_bind(category_id);
    }
    if let Some(q) = &filter.q {
        qb.push(" and t.description ilike ")
            .push_bind(format!("%{}%", escape_like(q)))
            .push(" escape '\\'");
    }
}

fn push_keyset(qb: &mut QueryBuilder<'_, Postgres>, sort: Sort, cursor: &Cursor) {
    match (sort, cursor) {
        (Sort::DateDesc | Sort::DateAsc, Cursor::Date { date, time, id }) => {
            let operator = if sort == Sort::DateDesc { "<" } else { ">" };
            qb.push(format!(" and (t.date, t.created_at, t.id) {operator} ("))
                .push_bind(*date)
                .push(", ")
                .push_bind(*time)
                .push(", ")
                .push_bind(*id)
                .push(")");
        }
        (Sort::AmountDesc | Sort::AmountAsc, Cursor::Amount { amount, id }) => {
            let operator = if sort == Sort::AmountDesc { "<" } else { ">" };
            qb.push(format!(" and (t.amount, t.id) {operator} ("))
                .push_bind(*amount)
                .push(", ")
                .push_bind(*id)
                .push(")");
        }
        (Sort::CategoryAsc | Sort::CategoryDesc, Cursor::Category { name, id }) => {
            let operator = if sort == Sort::CategoryDesc { "<" } else { ">" };
            qb.push(format!(" and (coalesce(c.name, ''), t.id) {operator} ("))
                .push_bind(name.clone())
                .push(", ")
                .push_bind(*id)
                .push(")");
        }
        _ => {}
    }
}

const SELECT_RESPONSE: &str = "select t.id, t.date, t.type::text as type, t.category_id, c.name as category_name, \
     t.description, t.amount, t.created_at, t.updated_at \
     from transactions t left join categories c on c.id = t.category_id";

#[derive(Debug)]
struct TransactionRow {
    id: Uuid,
    date: NaiveDate,
    r#type: String,
    category_id: Option<Uuid>,
    category_name: Option<String>,
    description: String,
    amount: i64,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

impl<'a> FromRow<'a, PgRow> for TransactionRow {
    fn from_row(row: &'a PgRow) -> Result<Self, sqlx::Error> {
        Ok(Self {
            id: row.get("id"),
            date: row.get("date"),
            r#type: row.get("type"),
            category_id: row.get("category_id"),
            category_name: row.get("category_name"),
            description: row.get("description"),
            amount: row.get("amount"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        })
    }
}

fn parse_type(raw: &str) -> Result<TxType, AppError> {
    match raw.to_ascii_lowercase().as_str() {
        "income" => Ok(TxType::Income),
        "expense" => Ok(TxType::Expense),
        other => {
            tracing::error!(%other, "jenis transaksi tidak dikenali");
            Err(AppError::internal())
        }
    }
}

fn into_response(row: TransactionRow) -> Result<TransactionResponse, AppError> {
    Ok(TransactionResponse {
        id: row.id,
        date: row.date,
        r#type: parse_type(&row.r#type)?,
        category_id: row.category_id,
        category_name: row.category_name,
        description: row.description,
        amount: row.amount,
        created_at: row.created_at,
        updated_at: row.updated_at,
    })
}

fn cursor_for(row: &TransactionRow, sort: Sort) -> String {
    match sort {
        Sort::DateDesc | Sort::DateAsc => encode_cursor(&[
            &row.date.to_string(),
            &row.created_at.to_rfc3339_opts(SecondsFormat::AutoSi, true),
            &row.id.to_string(),
        ]),
        Sort::AmountDesc | Sort::AmountAsc => {
            encode_cursor(&[&row.amount.to_string(), &row.id.to_string()])
        }
        Sort::CategoryAsc | Sort::CategoryDesc => encode_cursor(&[
            row.category_name.as_deref().unwrap_or(""),
            &row.id.to_string(),
        ]),
    }
}

async fn totals(
    pool: &PgPool,
    user_id: Uuid,
    filter: &Filter,
) -> Result<TransactionTotals, AppError> {
    let mut qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        "select coalesce(sum(case when t.type = 'income' then t.amount end), 0)::bigint as income, \
         coalesce(sum(case when t.type = 'expense' then t.amount end), 0)::bigint as expense \
         from transactions t left join categories c on c.id = t.category_id \
         where t.closing_id is null and t.user_id = ",
    );
    qb.push_bind(user_id);
    push_filters(&mut qb, filter);
    let row = qb.build().fetch_one(pool).await.map_err(|e| {
        tracing::error!("gagal hitung total transaksi: {e}");
        AppError::internal()
    })?;
    let income: i64 = row.try_get("income").map_err(|e| {
        tracing::error!("gagal baca total income: {e}");
        AppError::internal()
    })?;
    let expense: i64 = row.try_get("expense").map_err(|e| {
        tracing::error!("gagal baca total expense: {e}");
        AppError::internal()
    })?;
    Ok(TransactionTotals {
        income,
        expense,
        net: income - expense,
    })
}

async fn fetch_response(
    pool: &PgPool,
    user_id: Uuid,
    id: Uuid,
) -> Result<TransactionResponse, AppError> {
    let row = sqlx::query_as::<_, TransactionRow>(&format!(
        "{SELECT_RESPONSE} where t.closing_id is null and t.user_id = $1 and t.id = $2"
    ))
    .bind(user_id)
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(|e| {
        tracing::error!("gagal fetch transaction: {e}");
        AppError::internal()
    })?
    .ok_or_else(|| AppError::not_found("Transaksi tidak ditemukan"))?;
    into_response(row)
}

fn parse_id(raw: &str) -> Result<Uuid, AppError> {
    Uuid::parse_str(raw)
        .map_err(|_| AppError::bad_request("Invalid ID", "ID transaksi tidak valid"))
}

fn validate_upsert(req: &UpsertTransactionRequest) -> Result<NaiveDate, AppError> {
    let mut errors = Vec::new();
    let date = match NaiveDate::parse_from_str(&req.date, "%Y-%m-%d") {
        Ok(value) => Some(value),
        Err(_) => {
            errors.push(FieldError {
                field: "date".to_string(),
                message: "Format tanggal tidak valid (YYYY-MM-DD)".to_string(),
            });
            None
        }
    };
    if !(1..=999_999_999_999).contains(&req.amount) {
        errors.push(FieldError {
            field: "amount".to_string(),
            message: "Jumlah harus antara 1 dan 999999999999".to_string(),
        });
    }
    if req.description.chars().count() > 200 {
        errors.push(FieldError {
            field: "description".to_string(),
            message: "Deskripsi maksimal 200 karakter".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }
    if req.r#type == TxType::Income && req.category_id.is_none() {
        return Err(AppError::unprocessable("Pemasukan wajib punya sumber"));
    }
    Ok(date.unwrap_or_default())
}

async fn require_usable(
    pool: &PgPool,
    user_id: Uuid,
    category_id: Uuid,
    expected: &TxType,
) -> Result<(), AppError> {
    let row: Option<(String, bool)> = sqlx::query_as(
        "select type::text, archived from categories where id = $1 and user_id = $2",
    )
    .bind(category_id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|e| {
        tracing::error!("gagal cek kategori transaksi: {e}");
        AppError::internal()
    })?;
    let Some((category_type, archived)) = row else {
        return Err(AppError::not_found("Kategori tidak ditemukan"));
    };
    if archived {
        return Err(AppError::unprocessable("Kategori sudah diarsipkan"));
    }
    if category_type != expected.as_db_str() {
        return Err(AppError::unprocessable(
            "Jenis kategori tidak cocok dengan jenis transaksi",
        ));
    }
    Ok(())
}

/// `GET /api/v1/transactions` â€” daftar berjalan + total sesuai filter.
pub async fn list_transactions_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(params): Query<ListParams>,
) -> Result<Json<TransactionPage>, AppError> {
    let sort = Sort::parse(params.sort.as_deref())?;
    let filter = Filter::from_params(&params);
    let limit = params.limit.unwrap_or(50).clamp(1, 200);
    let keyset = params
        .cursor
        .as_deref()
        .filter(|cursor| !cursor.trim().is_empty())
        .map(|cursor| parse_keyset(cursor, sort))
        .transpose()?;

    let mut qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(SELECT_RESPONSE);
    qb.push(" where t.closing_id is null and t.user_id = ")
        .push_bind(user.id);
    push_filters(&mut qb, &filter);
    if let Some(cursor) = &keyset {
        push_keyset(&mut qb, sort, cursor);
    }
    qb.push(" order by ")
        .push(sort.order_by())
        .push(" limit ")
        .push_bind(limit + 1);
    let mut rows = qb
        .build_query_as::<TransactionRow>()
        .fetch_all(&state.pool)
        .await
        .map_err(|e| {
            tracing::error!("gagal list transactions: {e}");
            AppError::internal()
        })?;

    let has_next = rows.len() > limit as usize;
    if has_next {
        rows.truncate(limit as usize);
    }
    let next_cursor = if has_next {
        rows.last().map(|row| cursor_for(row, sort))
    } else {
        None
    };
    let mut items = Vec::with_capacity(rows.len());
    for row in rows {
        items.push(into_response(row)?);
    }
    let totals = totals(&state.pool, user.id, &filter).await?;
    Ok(Json(TransactionPage {
        items,
        next_cursor,
        totals,
    }))
}

/// `PUT /api/v1/transactions/{id}` â€” upsert idempotent dengan ID dari klien.
pub async fn upsert_transaction_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    Json(req): Json<UpsertTransactionRequest>,
) -> Result<(StatusCode, Json<TransactionResponse>), AppError> {
    let id = parse_id(&id)?;
    let date = validate_upsert(&req)?;
    if let Some(category_id) = req.category_id {
        require_usable(&state.pool, user.id, category_id, &req.r#type).await?;
    }
    let _existed =
        sqlx::query_scalar::<_, Uuid>("select id from transactions where id = $1 and user_id = $2")
            .bind(id)
            .bind(user.id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|e| {
                tracing::error!("gagal cek transaksi: {e}");
                AppError::internal()
            })?
            .is_some();

    let description = req.description.trim().to_string();
    let saved = sqlx::query_scalar::<_, Uuid>(
        r#"insert into transactions
             (id, user_id, date, type, category_id, description, amount, closing_id)
           values ($1, $2, $3, $4::tx_type, $5, $6, $7, null)
           on conflict (id) do update set
             date = excluded.date,
             type = excluded.type,
             category_id = excluded.category_id,
             description = excluded.description,
             amount = excluded.amount,
             updated_at = now()
           where transactions.user_id = $2
           returning id"#,
    )
    .bind(id)
    .bind(user.id)
    .bind(date)
    .bind(req.r#type.as_db_str())
    .bind(req.category_id)
    .bind(description)
    .bind(req.amount)
    .fetch_optional(&state.pool)
    .await
    .map_err(|e| {
        tracing::error!("gagal upsert transaction: {e}");
        AppError::internal()
    })?
    .ok_or_else(|| AppError::not_found("Transaksi tidak ditemukan"))?;

    let response = fetch_response(&state.pool, user.id, saved).await?;
    Ok((StatusCode::OK, Json(response)))
}

/// `GET /api/v1/transactions/{id}`.
pub async fn get_transaction_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<Json<TransactionResponse>, AppError> {
    let id = parse_id(&id)?;
    let response = fetch_response(&state.pool, user.id, id).await?;
    Ok(Json(response))
}

/// `PATCH /api/v1/transactions/{id}` â€” update sebagian field.
/// Bukan alias upsert: Java memakai PATCH terpisah dengan `UpdateTransactionRequest`.
pub async fn update_transaction_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
    Json(req): Json<UpdateTransactionRequest>,
) -> Result<Json<TransactionResponse>, AppError> {
    let id = parse_id(&id)?;
    let mut errors = Vec::new();
    let parsed_date = match &req.date {
        Some(raw) => match NaiveDate::parse_from_str(raw, "%Y-%m-%d") {
            Ok(value) => Some(value),
            Err(_) => {
                errors.push(FieldError {
                    field: "date".to_string(),
                    message: "Format tanggal tidak valid (YYYY-MM-DD)".to_string(),
                });
                None
            }
        },
        None => None,
    };
    if let Some(amount) = req.amount
        && !(1..=999_999_999_999).contains(&amount)
    {
        errors.push(FieldError {
            field: "amount".to_string(),
            message: "Jumlah harus antara 1 dan 999999999999".to_string(),
        });
    }
    if let Some(description) = &req.description
        && description.chars().count() > 200
    {
        errors.push(FieldError {
            field: "description".to_string(),
            message: "Deskripsi maksimal 200 karakter".to_string(),
        });
    }
    if !errors.is_empty() {
        return Err(AppError::validation(errors));
    }

    let current = fetch_response(&state.pool, user.id, id).await?;
    if req.r#type.is_some() || req.category_id.is_some() {
        let effective_type = req.r#type.clone().unwrap_or(current.r#type.clone());
        let effective_category = match req.category_id {
            Some(category) => category,
            None => current.category_id,
        };
        match effective_category {
            Some(category_id) => {
                require_usable(&state.pool, user.id, category_id, &effective_type).await?;
            }
            None if effective_type == TxType::Income => {
                return Err(AppError::unprocessable("Pemasukan wajib punya sumber"));
            }
            None => {}
        }
    }

    let mut qb: QueryBuilder<'_, Postgres> = QueryBuilder::new("update transactions set ");
    let mut has_field = false;
    if let Some(date) = parsed_date {
        if has_field {
            qb.push(", ");
        }
        qb.push("date = ").push_bind(date);
        has_field = true;
    }
    if let Some(r#type) = &req.r#type {
        if has_field {
            qb.push(", ");
        }
        qb.push("type = ")
            .push_bind(r#type.as_db_str().to_string())
            .push("::tx_type");
        has_field = true;
    }
    if let Some(category_id) = req.category_id {
        if has_field {
            qb.push(", ");
        }
        qb.push("category_id = ").push_bind(category_id);
        has_field = true;
    }
    if let Some(description) = &req.description {
        if has_field {
            qb.push(", ");
        }
        qb.push("description = ")
            .push_bind(description.trim().to_string());
        has_field = true;
    }
    if let Some(amount) = req.amount {
        if has_field {
            qb.push(", ");
        }
        qb.push("amount = ").push_bind(amount);
        has_field = true;
    }
    if !has_field {
        let response = fetch_response(&state.pool, user.id, id).await?;
        return Ok(Json(response));
    }
    qb.push(", updated_at = now() where id = ")
        .push_bind(id)
        .push(" and user_id = ")
        .push_bind(user.id)
        .push(" returning id");
    let saved = qb.build().fetch_optional(&state.pool).await.map_err(|e| {
        tracing::error!("gagal update transaction: {e}");
        AppError::internal()
    })?;
    if saved.is_none() {
        return Err(AppError::not_found("Transaksi tidak ditemukan"));
    }
    let response = fetch_response(&state.pool, user.id, id).await?;
    Ok(Json(response))
}

/// `DELETE /api/v1/transactions/{id}` â€” idempotent, selalu 204 untuk ID valid.
pub async fn delete_transaction_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<String>,
) -> Result<StatusCode, AppError> {
    let id = parse_id(&id)?;
    let result = sqlx::query("delete from transactions where id = $1 and user_id = $2")
        .bind(id)
        .bind(user.id)
        .execute(&state.pool)
        .await
        .map_err(|e| {
            tracing::error!("gagal delete transaction: {e}");
            AppError::internal()
        })?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("Transaksi tidak ditemukan"));
    }
    Ok(StatusCode::NO_CONTENT)
}

/// List transactions for a user with keyset pagination.
/// - `cursor`: last seen transaction id (optional; if None, starts from beginning)
/// - `limit`: max number of rows to return
#[allow(dead_code)]
pub async fn list_transactions(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    cursor: Option<Uuid>,
    limit: usize,
) -> Result<Vec<Transaction>, sqlx::Error> {
    let mut qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        "SELECT id, user_id, date, type, category_id, description, amount, closing_id, created_at, updated_at FROM transactions WHERE user_id = ",
    );
    qb.push_bind(user_id);
    qb.push(" AND closing_id IS NULL");

    if let Some(c) = cursor {
        qb.push(" AND id < ");
        qb.push_bind(c);
    }

    qb.push(" ORDER BY date DESC, created_at DESC, id DESC LIMIT ");
    qb.push_bind(limit as i64);

    qb.build_query_as::<Transaction>().fetch_all(pool).await
}

/// Get a transaction by ID; returns `AppError::not_found` if missing.
#[allow(dead_code)]
pub async fn get_transaction(pool: &sqlx::PgPool, id: Uuid) -> Result<Transaction, AppError> {
    let tx = sqlx::query_as::<_, Transaction>(
        r#"SELECT id, user_id, date, type, category_id, description, amount, closing_id, created_at, updated_at FROM transactions WHERE id = $1"#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await
    .map_err(|e| {
        tracing::error!("gagal fetch transaction: {e}");
        AppError::internal()
    })?
    .ok_or_else(|| AppError::not_found("Transaction not found"))?;
    Ok(tx)
}

/// Create a transaction from a request and user id.
/// Uses ON CONFLICT idempotent upsert with client-generated transaction ID.
#[allow(dead_code)]
pub async fn create_transaction(
    pool: &sqlx::PgPool,
    user_id: Uuid,
    req: &UpsertTransactionRequest,
) -> Result<Transaction, AppError> {
    let parsed_date = NaiveDate::parse_from_str(&req.date, "%Y-%m-%d")
        .map_err(|_| AppError::bad_request("date", "Format tanggal tidak valid (YYYY-MM-DD)"))?;
    let tx_id = Uuid::now_v7();
    let now = Utc::now();
    let result = sqlx::query_as::<_, Transaction>(
        r#"INSERT INTO transactions (id, user_id, date, type, category_id, description, amount, closing_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           ON CONFLICT (id) DO UPDATE SET
               date = EXCLUDED.date,
               type = EXCLUDED.type,
               category_id = EXCLUDED.category_id,
               description = EXCLUDED.description,
               amount = EXCLUDED.amount,
               updated_at = NOW()
           RETURNING id, user_id, date, type, category_id, description, amount, closing_id, created_at, updated_at"#,
    )
    .bind(tx_id)
    .bind(user_id)
    .bind(parsed_date)
    .bind(&req.r#type)
    .bind(req.category_id)
    .bind(&req.description)
    .bind(req.amount)
    .bind(None::<Uuid>)
    .bind(now)
    .bind(now)
    .fetch_one(pool)
    .await
    .map_err(|e| {
        tracing::error!("gagal create transaction: {e}");
        AppError::internal()
    })?;
    Ok(result)
}

/// Update a transaction; returns `AppError::not_found` if the transaction does not exist.
#[allow(dead_code)]
pub async fn update_transaction(
    pool: &sqlx::PgPool,
    id: Uuid,
    req: &UpdateTransactionRequest,
) -> Result<Transaction, AppError> {
    if req.date.is_none()
        && req.r#type.is_none()
        && req.category_id.is_none()
        && req.description.is_none()
        && req.amount.is_none()
    {
        return Err(AppError::bad_request(
            "update",
            "tidak ada field yang diupdate",
        ));
    }

    let parsed_date = match &req.date {
        Some(d) => Some(NaiveDate::parse_from_str(d, "%Y-%m-%d").map_err(|_| {
            AppError::bad_request("date", "Format tanggal tidak valid (YYYY-MM-DD)")
        })?),
        None => None,
    };

    let mut qb: QueryBuilder<'_, Postgres> = QueryBuilder::new("UPDATE transactions SET ");
    let mut sep = qb.separated(", ");

    if let Some(d) = parsed_date {
        sep.push("date = ");
        sep.push_bind_unseparated(d);
    }
    if let Some(t) = &req.r#type {
        sep.push("type = ");
        sep.push_bind_unseparated(t.clone());
    }
    if let Some(cid) = req.category_id {
        sep.push("category_id = ");
        sep.push_bind_unseparated(cid);
    }
    if let Some(desc) = &req.description {
        sep.push("description = ");
        sep.push_bind_unseparated(desc.clone());
    }
    if let Some(amount) = req.amount {
        sep.push("amount = ");
        sep.push_bind_unseparated(amount);
    }
    sep.push("updated_at = NOW()");

    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.push(" RETURNING id, user_id, date, type, category_id, description, amount, closing_id, created_at, updated_at");

    qb.build_query_as::<Transaction>()
        .fetch_one(pool)
        .await
        .map_err(|e| {
            if matches!(e, sqlx::Error::RowNotFound) {
                AppError::not_found("Transaction not found")
            } else {
                tracing::error!("gagal update transaction: {e}");
                AppError::internal()
            }
        })
}

/// Delete a transaction; returns `AppError::not_found` if the transaction does not exist.
#[allow(dead_code)]
pub async fn delete_transaction(pool: &sqlx::PgPool, id: Uuid) -> Result<(), AppError> {
    let result = sqlx::query(r#"DELETE FROM transactions WHERE id = $1"#)
        .bind(id)
        .execute(pool)
        .await
        .map_err(|e| {
            tracing::error!("gagal delete transaction: {e}");
            AppError::internal()
        })?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("Transaction not found"));
    }
    Ok(())
}

#[cfg(test)]
mod port_tests {
    use super::*;

    #[test]
    fn cursor_base64url_roundtrip() {
        let encoded = encode_cursor(&["2026-10-23", "2026-10-23T07:12:34.123456Z", "abc"]);
        assert!(!encoded.contains('='));
        assert!(!encoded.contains('+'));
        assert_eq!(
            decode_cursor(&encoded).as_deref(),
            Some("2026-10-23|2026-10-23T07:12:34.123456Z|abc")
        );
    }

    #[test]
    fn malformed_cursor_is_rejected() {
        let bad = parse_keyset("bogus!", Sort::DateDesc).unwrap_err();
        assert_eq!(bad.code, "INVALID_CURSOR");
        let wrong_parts = parse_keyset(&encode_cursor(&["1", "2"]), Sort::DateDesc).unwrap_err();
        assert_eq!(wrong_parts.code, "INVALID_CURSOR");
    }

    #[test]
    fn date_cursor_roundtrip() {
        let id = Uuid::parse_str("018f2c0a-3d4e-7f80-9abc-def012345678").unwrap();
        let time = DateTime::parse_from_rfc3339("2026-10-23T07:12:34.123456Z")
            .unwrap()
            .with_timezone(&Utc);
        let encoded = encode_cursor(&[
            "2026-10-23",
            &time.to_rfc3339_opts(SecondsFormat::AutoSi, true),
            &id.to_string(),
        ]);
        match parse_keyset(&encoded, Sort::DateDesc).unwrap() {
            Cursor::Date {
                date,
                time: parsed_time,
                id: parsed_id,
            } => {
                assert_eq!(date, NaiveDate::from_ymd_opt(2026, 10, 23).unwrap());
                assert_eq!(parsed_time, time);
                assert_eq!(parsed_id, id);
            }
            _ => panic!("cursor harus bertipe Date"),
        }
    }

    #[test]
    fn sort_default_and_unknown() {
        assert_eq!(Sort::parse(None).unwrap(), Sort::DateDesc);
        assert_eq!(Sort::parse(Some("amount_desc")).unwrap(), Sort::AmountDesc);
        assert_eq!(Sort::parse(Some("NOPE")).unwrap_err().code, "INVALID_SORT");
    }

    #[test]
    fn validation_rejects_bad_amount_description_and_income() {
        let req = UpsertTransactionRequest {
            date: "2026-10-23".to_string(),
            r#type: TxType::Income,
            category_id: None,
            description: "x".repeat(201),
            amount: 0,
        };
        let error = validate_upsert(&req).unwrap_err();
        assert_eq!(error.code, "VALIDATION_ERROR");
        assert_eq!(error.field_errors.map(|errors| errors.len()), Some(2));

        let valid = UpsertTransactionRequest {
            date: "2026-10-23".to_string(),
            r#type: TxType::Expense,
            category_id: None,
            description: "kopi".to_string(),
            amount: 10_000,
        };
        assert_eq!(validate_upsert(&valid).unwrap().to_string(), "2026-10-23");
    }

    #[test]
    fn escape_like_escapes_wildcards() {
        assert_eq!(escape_like("50%_\\diskon"), "50\\%\\_\\\\diskon");
    }
}
