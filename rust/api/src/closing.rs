use crate::extract::Json;
use crate::extract::{Path, Query};
use axum::extract::State;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::Response;
use chrono::{DateTime, Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, Row};
use uuid::Uuid;

use crate::error::AppError;
use crate::session::CurrentUser;
use crate::state::AppState;

const XLSX_MEDIA_TYPE: &str = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/// Wire shape from `docs/openapi.json#ClosingRecord`.
#[derive(Debug, Serialize)]
pub struct ClosingRecord {
    pub id: Uuid,
    #[serde(rename = "periodStart")]
    pub period_start: NaiveDate,
    #[serde(rename = "periodEnd")]
    pub period_end: NaiveDate,
    #[serde(rename = "totalIncome")]
    pub total_income: i64,
    #[serde(rename = "totalExpense")]
    pub total_expense: i64,
    pub net: i64,
    #[serde(rename = "txCount")]
    pub tx_count: i32,
    #[serde(rename = "fileName")]
    pub file_name: String,
    #[serde(rename = "closedAt")]
    pub closed_at: DateTime<Utc>,
}

/// Wire shape from `docs/openapi.json#ClosingPreview`.
#[derive(Debug, Serialize)]
pub struct ClosingPreview {
    pub from: NaiveDate,
    pub to: NaiveDate,
    #[serde(rename = "txCount")]
    pub tx_count: i64,
    #[serde(rename = "totalIncome")]
    pub total_income: i64,
    #[serde(rename = "totalExpense")]
    pub total_expense: i64,
    pub net: i64,
}

#[derive(Debug, Deserialize)]
pub struct ClosingRangeQuery {
    pub from: Option<NaiveDate>,
    pub to: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
pub struct ClosePeriodRequest {
    pub from: NaiveDate,
    pub to: NaiveDate,
}

#[derive(Debug, Deserialize)]
pub struct DeleteDataQuery {
    pub confirm: Option<String>,
}

#[derive(Debug, Clone)]
struct Totals {
    count: i64,
    income: i64,
    expense: i64,
}

impl Totals {
    fn net(&self) -> i64 {
        self.income - self.expense
    }
}

#[derive(Debug)]
struct ExportRow {
    #[allow(dead_code)]
    id: Uuid,
    date: NaiveDate,
    tx_type: String,
    category_id: Option<Uuid>,
    category_name: Option<String>,
    description: String,
    amount: i64,
}

#[derive(Debug)]
struct Subtotal {
    category_id: Option<Uuid>,
    category_name: Option<String>,
    tx_type: String,
    subtotal: i64,
    budget_amount: Option<i64>,
    difference: Option<i64>,
}

struct ClosingExport {
    record: ClosingRecord,
    rows: Vec<ExportRow>,
    subtotals: Vec<Subtotal>,
}

pub async fn list_closings_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
) -> Result<Json<Vec<ClosingRecord>>, AppError> {
    let rows = sqlx::query(
        r#"SELECT id, period_start, period_end, total_income, total_expense, net,
                  tx_count, file_name, closed_at
             FROM closings
            WHERE user_id = $1
            ORDER BY closed_at DESC, id DESC"#,
    )
    .bind(user.id)
    .fetch_all(&state.pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal membaca riwayat closings");
        AppError::internal()
    })?;

    rows.iter()
        .map(map_record)
        .collect::<Result<Vec<_>, _>>()
        .map(Json)
}

pub async fn preview_closings_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Query(params): Query<ClosingRangeQuery>,
) -> Result<Json<ClosingPreview>, AppError> {
    let timezone: Option<String> =
        sqlx::query_scalar(r#"SELECT timezone FROM users WHERE id = $1"#)
            .bind(user.id)
            .fetch_optional(&state.pool)
            .await
            .map_err(|error| {
                tracing::error!(%error, "gagal membaca timezone pengguna");
                AppError::internal()
            })?;

    let mut from = params.from;
    let mut to = params.to;
    if from.is_none() || to.is_none() {
        let bounds: Option<(Option<NaiveDate>, Option<NaiveDate>)> = sqlx::query_as(
            r#"SELECT min(date) AS first_date, max(date) AS last_date
                 FROM transactions
                WHERE user_id = $1 AND closing_id IS NULL"#,
        )
        .bind(user.id)
        .fetch_optional(&state.pool)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal membaca rentang transaksi berjalan");
            AppError::internal()
        })?;
        let (first, last) = bounds.unwrap_or((None, None));
        if from.is_none() {
            from = Some(first.unwrap_or_else(|| local_today(timezone.as_deref())));
        }
        if to.is_none() {
            to = Some(last.unwrap_or_else(|| local_today(timezone.as_deref())));
        }
    }
    let (from, to) = validate(from.unwrap(), to.unwrap())?;
    let totals = open_totals(&state.pool, user.id, from, to).await?;

    Ok(Json(ClosingPreview {
        from,
        to,
        tx_count: totals.count,
        total_income: totals.income,
        total_expense: totals.expense,
        net: totals.net(),
    }))
}

pub async fn close_period_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Json(body): Json<ClosePeriodRequest>,
) -> Result<(StatusCode, Json<ClosingRecord>), AppError> {
    let (from, to) = validate(body.from, body.to)?;
    let mut tx = state.pool.begin().await.map_err(|error| {
        tracing::error!(%error, "gagal memulai transaksi tutup periode");
        AppError::internal()
    })?;

    let totals = open_totals_tx(&mut tx, user.id, from, to).await?;
    if totals.count == 0 {
        return Err(AppError::unprocessable(
            "Tidak ada transaksi untuk rentang ini",
        ));
    }

    let id = Uuid::now_v7();
    let file_name = file_name(from, to);
    let saved: Option<(Uuid, DateTime<Utc>)> = sqlx::query_as(
        r#"INSERT INTO closings (id, user_id, period_start, period_end, total_income,
                                 total_expense, net, tx_count, file_name)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id, closed_at"#,
    )
    .bind(id)
    .bind(user.id)
    .bind(from)
    .bind(to)
    .bind(totals.income)
    .bind(totals.expense)
    .bind(totals.net())
    .bind(totals.count as i32)
    .bind(&file_name)
    .fetch_optional(&mut *tx)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal menyimpan arsip closing");
        AppError::internal()
    })?;
    let Some((saved_id, closed_at)) = saved else {
        return Err(AppError::internal());
    };

    sqlx::query(
        r#"UPDATE transactions SET closing_id = $1
            WHERE user_id = $2 AND closing_id IS NULL AND date >= $3 AND date <= $4"#,
    )
    .bind(id)
    .bind(user.id)
    .bind(from)
    .bind(to)
    .execute(&mut *tx)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal mengarsipkan transaksi");
        AppError::internal()
    })?;
    tx.commit().await.map_err(|error| {
        tracing::error!(%error, "gagal commit tutup periode");
        AppError::internal()
    })?;

    Ok((
        StatusCode::CREATED,
        Json(ClosingRecord {
            id: saved_id,
            period_start: from,
            period_end: to,
            total_income: totals.income,
            total_expense: totals.expense,
            net: totals.net(),
            tx_count: totals.count as i32,
            file_name,
            closed_at,
        }),
    ))
}

pub async fn reopen_closing_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, AppError> {
    let mut tx = state.pool.begin().await.map_err(|error| {
        tracing::error!(%error, "gagal memulai transaksi buka kembali");
        AppError::internal()
    })?;
    require_tx(&mut tx, user.id, id).await?;
    sqlx::query(r#"UPDATE transactions SET closing_id = NULL WHERE closing_id = $1"#)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal mengembalikan transaksi");
            AppError::internal()
        })?;
    sqlx::query(r#"DELETE FROM closings WHERE id = $1 AND user_id = $2"#)
        .bind(id)
        .bind(user.id)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menghapus log arsip");
            AppError::internal()
        })?;
    tx.commit().await.map_err(|error| {
        tracing::error!(%error, "gagal commit buka kembali");
        AppError::internal()
    })?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_closing_data_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
    Query(params): Query<DeleteDataQuery>,
) -> Result<StatusCode, AppError> {
    let mut tx = state.pool.begin().await.map_err(|error| {
        tracing::error!(%error, "gagal memulai transaksi hapus data");
        AppError::internal()
    })?;
    require_tx(&mut tx, user.id, id).await?;
    let Some(confirm) = params.confirm.as_deref() else {
        return Err(AppError::malformed());
    };
    if confirm != "HAPUS" {
        return Err(AppError::bad_request(
            "CONFIRM_MISMATCH",
            "Ketik HAPUS untuk konfirmasi",
        ));
    }
    sqlx::query(r#"DELETE FROM transactions WHERE closing_id = $1"#)
        .bind(id)
        .execute(&mut *tx)
        .await
        .map_err(|error| {
            tracing::error!(%error, "gagal menghapus transaksi arsip");
            AppError::internal()
        })?;
    tx.commit().await.map_err(|error| {
        tracing::error!(%error, "gagal commit hapus data");
        AppError::internal()
    })?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn export_closing_xlsx_handler(
    State(state): State<AppState>,
    CurrentUser(user): CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Response, AppError> {
    let record = require(&state.pool, user.id, id).await?;
    let rows = export_rows(&state.pool, user.id, id).await?;

    let budgets: Vec<(Uuid, String, i64)> = sqlx::query_as(
        r#"SELECT category_id, period::text AS period, amount
             FROM budgets
            WHERE user_id = $1
            ORDER BY category_id ASC"#,
    )
    .bind(user.id)
    .fetch_all(&state.pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal membaca budget untuk ekspor");
        AppError::internal()
    })?;

    let days = (record.period_end - record.period_start).num_days() + 1;
    let mut periods: std::collections::HashMap<Uuid, &str> = std::collections::HashMap::new();
    let mut amounts: std::collections::HashMap<Uuid, i64> = std::collections::HashMap::new();
    for (category_id, period, amount) in &budgets {
        periods.insert(
            *category_id,
            if period.eq_ignore_ascii_case("MONTHLY") {
                "MONTHLY"
            } else {
                "DAILY"
            },
        );
        amounts.insert(*category_id, *amount);
    }

    let mut subtotals: Vec<Subtotal> = Vec::new();
    for row in &rows {
        let existing = subtotals.iter_mut().find(|sub| {
            sub.tx_type == row.tx_type
                && sub.category_id == row.category_id
                && sub.category_name == row.category_name
        });
        if let Some(sub) = existing {
            sub.subtotal += row.amount;
        } else {
            subtotals.push(Subtotal {
                category_id: row.category_id,
                category_name: row.category_name.clone(),
                tx_type: row.tx_type.clone(),
                subtotal: row.amount,
                budget_amount: None,
                difference: None,
            });
        }
    }

    for sub in &mut subtotals {
        if sub.tx_type == "EXPENSE"
            && let (Some(_category_id), Some(period), Some(amount)) = (
                sub.category_id,
                sub.category_id.and_then(|id| periods.get(&id)),
                sub.category_id.and_then(|id| amounts.get(&id)),
            )
        {
            let budget = if *period == "MONTHLY" {
                *amount
            } else {
                amount.saturating_mul(days)
            };
            sub.budget_amount = Some(budget);
            sub.difference = Some(sub.subtotal - budget);
        }
    }
    subtotals.sort_by(|a, b| {
        let a_rank = if a.tx_type == "INCOME" { 1 } else { 0 };
        let b_rank = if b.tx_type == "INCOME" { 1 } else { 0 };
        a_rank
            .cmp(&b_rank)
            .then_with(|| {
                a.category_name
                    .as_deref()
                    .unwrap_or("")
                    .cmp(b.category_name.as_deref().unwrap_or(""))
            })
            .then_with(|| {
                a.category_id
                    .map(|id| id.to_string())
                    .unwrap_or_default()
                    .cmp(&b.category_id.map(|id| id.to_string()).unwrap_or_default())
            })
    });

    let export = ClosingExport {
        record,
        rows,
        subtotals,
    };
    let bytes = build_xlsx(&export)?;
    let disposition = format!(
        "attachment; filename=\"{}\"; filename*=UTF-8''{}",
        export.record.file_name,
        urlencoding::encode(&export.record.file_name)
    );
    let mut response = Response::new(axum::body::Body::from(bytes));
    response.headers_mut().insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static(XLSX_MEDIA_TYPE),
    );
    if let Ok(value) = HeaderValue::from_str(&disposition) {
        response
            .headers_mut()
            .insert(header::CONTENT_DISPOSITION, value);
    }
    Ok(response)
}

fn map_record(row: &sqlx::postgres::PgRow) -> Result<ClosingRecord, AppError> {
    Ok(ClosingRecord {
        id: row.get("id"),
        period_start: row.get("period_start"),
        period_end: row.get("period_end"),
        total_income: row.get::<i64, _>("total_income"),
        total_expense: row.get::<i64, _>("total_expense"),
        net: row.get::<i64, _>("net"),
        tx_count: row.get::<i32, _>("tx_count"),
        file_name: row.get("file_name"),
        closed_at: row.get("closed_at"),
    })
}

async fn require(pool: &PgPool, user_id: Uuid, id: Uuid) -> Result<ClosingRecord, AppError> {
    let row = sqlx::query(
        r#"SELECT id, period_start, period_end, total_income, total_expense, net,
                  tx_count, file_name, closed_at
             FROM closings
            WHERE id = $1 AND user_id = $2"#,
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal mencari arsip closing");
        AppError::internal()
    })?
    .ok_or_else(|| AppError::not_found("Arsip tidak ditemukan"))?;
    map_record(&row)
}

async fn require_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    user_id: Uuid,
    id: Uuid,
) -> Result<ClosingRecord, AppError> {
    let row = sqlx::query(
        r#"SELECT id, period_start, period_end, total_income, total_expense, net,
                  tx_count, file_name, closed_at
             FROM closings
            WHERE id = $1 AND user_id = $2"#,
    )
    .bind(id)
    .bind(user_id)
    .fetch_optional(&mut **tx)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal mencari arsip closing");
        AppError::internal()
    })?
    .ok_or_else(|| AppError::not_found("Arsip tidak ditemukan"))?;
    map_record(&row)
}

async fn export_rows(
    pool: &PgPool,
    user_id: Uuid,
    closing_id: Uuid,
) -> Result<Vec<ExportRow>, AppError> {
    let rows = sqlx::query(
        r#"SELECT t.id, t.date, t.type::text AS type, t.category_id,
                  c.name AS category_name, t.description, t.amount
             FROM transactions t
             LEFT JOIN categories c ON c.id = t.category_id
            WHERE t.user_id = $1 AND t.closing_id = $2
            ORDER BY t.date ASC, t.created_at ASC, t.id ASC"#,
    )
    .bind(user_id)
    .bind(closing_id)
    .fetch_all(pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal membaca baris ekspor");
        AppError::internal()
    })?;

    rows.iter()
        .map(|row| {
            Ok(ExportRow {
                id: row.get("id"),
                date: row.get("date"),
                tx_type: row.get::<String, _>("type").to_uppercase(),
                category_id: row.get("category_id"),
                category_name: row.get("category_name"),
                description: row.get("description"),
                amount: row.get::<i64, _>("amount"),
            })
        })
        .collect()
}

async fn open_totals(
    pool: &PgPool,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<Totals, AppError> {
    let row = sqlx::query(
        r#"SELECT count(*)::bigint AS tx_count,
                  coalesce(sum(case when type = 'income' then amount end), 0)::bigint AS income,
                  coalesce(sum(case when type = 'expense' then amount end), 0)::bigint AS expense
             FROM transactions
            WHERE user_id = $1 AND closing_id IS NULL AND date >= $2 AND date <= $3"#,
    )
    .bind(user_id)
    .bind(from)
    .bind(to)
    .fetch_one(pool)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal menghitung total transaksi berjalan");
        AppError::internal()
    })?;
    Ok(Totals {
        count: row.get::<i64, _>("tx_count"),
        income: row.get::<i64, _>("income"),
        expense: row.get::<i64, _>("expense"),
    })
}

async fn open_totals_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    user_id: Uuid,
    from: NaiveDate,
    to: NaiveDate,
) -> Result<Totals, AppError> {
    let row = sqlx::query(
        r#"SELECT count(*)::bigint AS tx_count,
                  coalesce(sum(case when type = 'income' then amount end), 0)::bigint AS income,
                  coalesce(sum(case when type = 'expense' then amount end), 0)::bigint AS expense
             FROM transactions
            WHERE user_id = $1 AND closing_id IS NULL AND date >= $2 AND date <= $3"#,
    )
    .bind(user_id)
    .bind(from)
    .bind(to)
    .fetch_one(&mut **tx)
    .await
    .map_err(|error| {
        tracing::error!(%error, "gagal menghitung total transaksi berjalan");
        AppError::internal()
    })?;
    Ok(Totals {
        count: row.get::<i64, _>("tx_count"),
        income: row.get::<i64, _>("income"),
        expense: row.get::<i64, _>("expense"),
    })
}

fn validate(from: NaiveDate, to: NaiveDate) -> Result<(NaiveDate, NaiveDate), AppError> {
    if from > to {
        return Err(AppError::bad_request(
            "INVALID_RANGE",
            "Rentang tanggal tidak valid",
        ));
    }
    Ok((from, to))
}

fn file_name(from: NaiveDate, to: NaiveDate) -> String {
    format!(
        "closing_{:04}{:02}{:02}-{:04}{:02}{:02}.xlsx",
        from.year(),
        from.month(),
        from.day(),
        to.year(),
        to.month(),
        to.day()
    )
}

fn local_today(timezone: Option<&str>) -> NaiveDate {
    timezone
        .and_then(|tz| tz.parse::<chrono_tz::Tz>().ok())
        .map(|tz| Utc::now().with_timezone(&tz).date_naive())
        .unwrap_or_else(|| Utc::now().date_naive())
}

fn build_xlsx(export: &ClosingExport) -> Result<Vec<u8>, AppError> {
    let mut sheet = String::new();
    sheet.push_str(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="2" width="12" customWidth="1"/><col min="3" max="3" width="28" customWidth="1"/><col min="4" max="4" width="36" customWidth="1"/><col min="5" max="7" width="16" customWidth="1"/></cols><sheetData>"#,
    );

    let mut row_index = 1usize;
    sheet.push_str(&label_row(row_index, 0, "Periode", 1));
    let period = format!(
        "{} - {}",
        export.record.period_start.format("%d/%m/%Y"),
        export.record.period_end.format("%d/%m/%Y")
    );
    sheet.push_str(&label_row(row_index, 1, &period, 0));
    row_index += 1;
    sheet.push_str(&label_row(row_index, 0, "Total Pemasukan", 0));
    sheet.push_str(&number_row(row_index, 1, export.record.total_income));
    row_index += 1;
    sheet.push_str(&label_row(row_index, 0, "Total Pengeluaran", 0));
    sheet.push_str(&number_row(row_index, 1, export.record.total_expense));
    row_index += 1;
    sheet.push_str(&label_row(row_index, 0, "Selisih", 0));
    sheet.push_str(&number_row(row_index, 1, export.record.net));
    row_index += 1;
    // Row 5 (1-based Excel) blank, matching Java row 4 (0-based).
    row_index += 1;

    let headers = [
        "Tanggal",
        "Jenis",
        "Kategori",
        "Keterangan",
        "Jumlah",
        "Budget",
        "Selisih",
    ];
    for (col, text) in headers.iter().enumerate() {
        sheet.push_str(&label_row(row_index, col, text, 1));
    }
    let excel_header_row = row_index; // 6
    row_index += 1;

    let mut last_data_excel_row: Option<usize> = None;
    for item in &export.rows {
        sheet.push_str(&date_row(row_index, 0, item.date));
        sheet.push_str(&label_row(
            row_index,
            1,
            if item.tx_type == "INCOME" {
                "pemasukan"
            } else {
                "pengeluaran"
            },
            0,
        ));
        sheet.push_str(&label_row(
            row_index,
            2,
            &safe(item.category_name.as_deref().unwrap_or("-")),
            0,
        ));
        sheet.push_str(&label_row(row_index, 3, &safe(&item.description), 0));
        sheet.push_str(&number_row(row_index, 4, item.amount));
        last_data_excel_row = Some(row_index);
        row_index += 1;
    }

    let mut grand_amount = 0i64;
    let mut grand_budget: Option<i64> = None;
    let mut grand_difference: Option<i64> = None;
    for sub in &export.subtotals {
        sheet.push_str(&label_row(
            row_index,
            2,
            &safe(sub.category_name.as_deref().unwrap_or("-")),
            1,
        ));
        sheet.push_str(&label_row(row_index, 3, "Subtotal", 1));
        sheet.push_str(&number_row(row_index, 4, sub.subtotal));
        if let Some(budget) = sub.budget_amount {
            sheet.push_str(&number_row(row_index, 5, budget));
            grand_budget = Some(grand_budget.unwrap_or(0) + budget);
        }
        if let Some(difference) = sub.difference {
            sheet.push_str(&number_row(row_index, 6, difference));
            grand_difference = Some(grand_difference.unwrap_or(0) + difference);
        }
        grand_amount += sub.subtotal;
        row_index += 1;
    }
    sheet.push_str(&label_row(row_index, 3, "Grand Total", 1));
    sheet.push_str(&number_row(row_index, 4, grand_amount));
    if let Some(budget) = grand_budget {
        sheet.push_str(&number_row(row_index, 5, budget));
    }
    if let Some(difference) = grand_difference {
        sheet.push_str(&number_row(row_index, 6, difference));
    }
    sheet.push_str("</sheetData>");
    if let Some(last_data) = last_data_excel_row {
        sheet.push_str(&format!(
            "<autoFilter ref=\"A{}:G{}\"/>",
            excel_header_row, last_data
        ));
    }
    sheet.push_str("</worksheet>");

    let content_types = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>"#;
    let root_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>"#;
    let workbook = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Arsip" sheetId="1" r:id="rId1"/></sheets></workbook>"#;
    let workbook_rels = r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>"#;
    let styles = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"><numFmts count=\"2\"><numFmt numFmtId=\"164\" formatCode=\"#,##0\"/><numFmt numFmtId=\"165\" formatCode=\"dd/mm/yyyy\"/></numFmts><fonts count=\"2\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts><fills count=\"1\"><fill><patternFill patternType=\"none\"/></fill></fills><borders count=\"1\"><border/></borders><cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"4\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/><xf numFmtId=\"0\" fontId=\"1\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/><xf numFmtId=\"164\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\"/><xf numFmtId=\"165\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\"/></cellXfs></styleSheet>";

    Ok(zip_store(vec![
        ("[Content_Types].xml", content_types.as_bytes()),
        ("_rels/.rels", root_rels.as_bytes()),
        ("xl/workbook.xml", workbook.as_bytes()),
        ("xl/_rels/workbook.xml.rels", workbook_rels.as_bytes()),
        ("xl/worksheets/sheet1.xml", sheet.as_bytes()),
        ("xl/styles.xml", styles.as_bytes()),
    ]))
}

fn safe(text: &str) -> String {
    if let Some(first) = text.chars().next()
        && matches!(first, '=' | '+' | '-' | '@' | '\t' | '\r')
    {
        format!("'{text}")
    } else {
        text.to_string()
    }
}

fn xml_escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn col_name(col: usize) -> String {
    let mut value = col + 1;
    let mut result = String::new();
    while value > 0 {
        let rest = (value - 1) % 26;
        result.insert(0, (b'A' + rest as u8) as char);
        value = (value - 1) / 26;
    }
    result
}

fn label_row(row: usize, col: usize, text: &str, style: usize) -> String {
    format!(
        "<c r=\"{}{}\" t=\"inlineStr\" s=\"{}\"><is><t xml:space=\"preserve\">{}</t></is></c>",
        col_name(col),
        row,
        style,
        xml_escape(text)
    )
}

fn number_row(row: usize, col: usize, value: i64) -> String {
    format!(
        "<c r=\"{}{}\" s=\"2\"><v>{}</v></c>",
        col_name(col),
        row,
        value
    )
}

fn date_row(row: usize, col: usize, date: NaiveDate) -> String {
    format!(
        "<c r=\"{}{}\" s=\"3\"><v>{}</v></c>",
        col_name(col),
        row,
        excel_date(date)
    )
}

fn excel_date(date: NaiveDate) -> i64 {
    let base = NaiveDate::from_ymd_opt(1899, 12, 30).expect("base date valid");
    (date - base).num_days()
}

fn crc32(data: &[u8]) -> u32 {
    let mut crc = 0xffff_ffffu32;
    for byte in data {
        crc ^= *byte as u32;
        for _ in 0..8 {
            crc = if crc & 1 == 1 {
                (crc >> 1) ^ 0xedb8_8320
            } else {
                crc >> 1
            };
        }
    }
    !crc
}

fn push_u16(out: &mut Vec<u8>, value: u16) {
    out.extend_from_slice(&value.to_le_bytes());
}

fn push_u32(out: &mut Vec<u8>, value: u32) {
    out.extend_from_slice(&value.to_le_bytes());
}

/// Minimal ZIP writer: STORE method only, no compression crate needed.
fn zip_store(parts: Vec<(&str, &[u8])>) -> Vec<u8> {
    let mut out = Vec::new();
    let mut directory: Vec<(Vec<u8>, u32, u32, u32, u32)> = Vec::new();

    for (name, data) in parts {
        let name_bytes = name.as_bytes();
        let checksum = crc32(data);
        let offset = out.len() as u32;
        push_u32(&mut out, 0x0403_4b50);
        push_u16(&mut out, 20);
        push_u16(&mut out, 0x0800);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u32(&mut out, checksum);
        push_u32(&mut out, data.len() as u32);
        push_u32(&mut out, data.len() as u32);
        push_u16(&mut out, name_bytes.len() as u16);
        push_u16(&mut out, 0);
        out.extend_from_slice(name_bytes);
        out.extend_from_slice(data);
        directory.push((
            name_bytes.to_vec(),
            checksum,
            offset,
            data.len() as u32,
            name_bytes.len() as u32,
        ));
    }

    let directory_offset = out.len() as u32;
    for (name, checksum, offset, size, name_len) in &directory {
        push_u32(&mut out, 0x0201_4b50);
        push_u16(&mut out, 20);
        push_u16(&mut out, 20);
        push_u16(&mut out, 0x0800);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u32(&mut out, *checksum);
        push_u32(&mut out, *size);
        push_u32(&mut out, *size);
        push_u16(&mut out, *name_len as u16);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u16(&mut out, 0);
        push_u32(&mut out, 0);
        push_u32(&mut out, *offset);
        out.extend_from_slice(name);
    }
    let directory_size = out.len() as u32 - directory_offset;
    push_u32(&mut out, 0x0605_4b50);
    push_u16(&mut out, 0);
    push_u16(&mut out, 0);
    push_u16(&mut out, directory.len() as u16);
    push_u16(&mut out, directory.len() as u16);
    push_u32(&mut out, directory_size);
    push_u32(&mut out, directory_offset);
    push_u16(&mut out, 0);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::TimeZone;

    fn sample_record() -> ClosingRecord {
        ClosingRecord {
            id: Uuid::nil(),
            period_start: NaiveDate::from_ymd_opt(2026, 10, 1).unwrap(),
            period_end: NaiveDate::from_ymd_opt(2026, 10, 3).unwrap(),
            total_income: 1_000_000,
            total_expense: 250_000,
            net: 750_000,
            tx_count: 0,
            file_name: "closing_20261001-20261003.xlsx".to_string(),
            closed_at: Utc.with_ymd_and_hms(2026, 10, 3, 10, 0, 0).unwrap(),
        }
    }

    fn zip_entry<'a>(bytes: &'a [u8], name: &str) -> &'a [u8] {
        let needle = name.as_bytes();
        let mut i = 0usize;
        while i + 30 <= bytes.len() {
            if &bytes[i..i + 4] == b"PK\x03\x04" {
                let name_len =
                    u16::from_le_bytes(bytes[i + 26..i + 28].try_into().unwrap()) as usize;
                let extra_len =
                    u16::from_le_bytes(bytes[i + 28..i + 30].try_into().unwrap()) as usize;
                let data_len =
                    u32::from_le_bytes(bytes[i + 22..i + 26].try_into().unwrap()) as usize;
                let start = i + 30 + name_len + extra_len;
                let end = start + data_len;
                if &bytes[i + 30..i + 30 + name_len] == needle {
                    return &bytes[start..end];
                }
                i = end;
            } else {
                i += 1;
            }
        }
        panic!("zip entry not found: {name}");
    }

    #[test]
    fn excel_empty_layout_matches_java_rows() {
        let export = ClosingExport {
            record: sample_record(),
            rows: Vec::new(),
            subtotals: Vec::new(),
        };
        let bytes = build_xlsx(&export).expect("xlsx bytes");
        let sheet = String::from_utf8_lossy(zip_entry(&bytes, "xl/worksheets/sheet1.xml"));

        assert!(sheet.contains("<pane ySplit=\"6\" topLeftCell=\"A7\""));
        assert!(sheet.contains(
            r#"<c r="A6" t="inlineStr" s="1"><is><t xml:space="preserve">Tanggal</t></is></c>"#
        ));
        assert!(sheet.contains(
            r#"<c r="D7" t="inlineStr" s="1"><is><t xml:space="preserve">Grand Total</t></is></c>"#
        ));
        assert!(!sheet.contains("<autoFilter"));
    }

    #[test]
    fn excel_data_uses_date_cells_safe_names_and_autofilter() {
        let cat = Uuid::nil();
        let export = ClosingExport {
            record: sample_record(),
            rows: vec![ExportRow {
                id: Uuid::nil(),
                date: NaiveDate::from_ymd_opt(2026, 10, 2).unwrap(),
                tx_type: "EXPENSE".to_string(),
                category_id: Some(cat),
                category_name: Some("=Kategori".to_string()),
                description: "@cmd".to_string(),
                amount: 1000,
            }],
            subtotals: vec![Subtotal {
                category_id: Some(cat),
                category_name: Some("=Kategori".to_string()),
                tx_type: "EXPENSE".to_string(),
                subtotal: 1000,
                budget_amount: None,
                difference: None,
            }],
        };
        let bytes = build_xlsx(&export).expect("xlsx bytes");
        let sheet = String::from_utf8_lossy(zip_entry(&bytes, "xl/worksheets/sheet1.xml"));

        let serial = excel_date(NaiveDate::from_ymd_opt(2026, 10, 2).unwrap());
        assert!(sheet.contains(&format!(r#"<c r="A7" s="3"><v>{serial}</v></c>"#)));
        assert!(sheet.contains(
            r#"<c r="C7" t="inlineStr" s="0"><is><t xml:space="preserve">&apos;=Kategori</t></is></c>"#
        ));
        assert!(sheet.contains(
            r#"<c r="D7" t="inlineStr" s="0"><is><t xml:space="preserve">&apos;@cmd</t></is></c>"#
        ));
        assert!(sheet.contains(
            r#"<c r="C8" t="inlineStr" s="1"><is><t xml:space="preserve">&apos;=Kategori</t></is></c>"#
        ));
        assert!(sheet.contains(r#"<autoFilter ref="A6:G7"/>"#));
    }
}
