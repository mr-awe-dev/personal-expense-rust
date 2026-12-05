use axum::extract::{Multipart, State};
use chrono::{Duration as ChronoDuration, Local, NaiveDate};
use fancy_regex::Regex;
use serde::Serialize;
use std::io::Write;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;
use tokio::time::timeout as tokio_timeout;

use crate::error::AppError;
use crate::extract::Json;
use crate::session::CurrentUser;
use crate::state::AppState;

const MAX_BYTES_DEFAULT: usize = 10 * 1024 * 1024;

#[derive(Debug, Serialize)]
pub struct ReceiptScanResponse {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amount: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub confidence: i32,
    #[serde(rename = "ocrText", skip_serializing_if = "Option::is_none")]
    pub ocr_text: Option<String>,
}

pub async fn scan_receipt_handler(
    State(state): State<AppState>,
    _user: CurrentUser,
    mut multipart: Multipart,
) -> Result<Json<ReceiptScanResponse>, AppError> {
    let cfg = &state.config.receipt;
    let max_bytes = if cfg.max_image_bytes == 0 {
        MAX_BYTES_DEFAULT
    } else {
        cfg.max_image_bytes
    };
    let (bytes, content_type) = read_image(&mut multipart, max_bytes).await?;

    let mut temp = tempfile::Builder::new()
        .suffix(extension_for(content_type.as_deref()))
        .tempfile()
        .map_err(|_| service_unavailable())?;
    temp.write_all(&bytes).map_err(|_| service_unavailable())?;
    temp.flush().map_err(|_| service_unavailable())?;

    let text = match extract_text(temp.path(), cfg).await {
        Ok(t) => t,
        Err(ReceiptOcrError::Unreadable) => return Err(unreadable()),
    };
    if text.trim().is_empty() {
        return Err(unreadable());
    }

    let mut parsed = parse(&text);
    let mut best_text = text.clone();

    match tempfile::Builder::new().suffix(".png").tempfile() {
        Ok(proc) => {
            if ReceiptImagePreprocessor::preprocess(temp.path(), proc.path()) {
                match extract_text(proc.path(), cfg).await {
                    Ok(proc_text) if !proc_text.trim().is_empty() => {
                        let proc_parsed = parse(&proc_text);
                        if proc_parsed.confidence > parsed.confidence {
                            parsed = proc_parsed;
                            best_text = proc_text;
                        }
                    }
                    Ok(_) => {}
                    Err(ReceiptOcrError::Unreadable) => {
                        tracing::debug!("OCR preprocessing pass gagal, pakai hasil asli");
                    }
                }
            }
        }
        Err(e) => tracing::debug!(%e, "temp pra-pemrosesan gagal dibuat"),
    }

    Ok(Json(ReceiptScanResponse {
        amount: parsed.amount,
        date: parsed.date.map(|d| d.to_string()),
        description: parsed.merchant,
        confidence: parsed.confidence.clamp(0, 100),
        ocr_text: if cfg.debug_return_ocr_text {
            Some(best_text)
        } else {
            None
        },
    }))
}

async fn read_image(
    multipart: &mut Multipart,
    max: usize,
) -> Result<(Vec<u8>, Option<String>), AppError> {
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::bad_request("INVALID_IMAGE", "Multipart tidak valid"))?
    {
        if field.name() != Some("file") {
            continue;
        }
        let ct = field.content_type().map(|s| s.to_string());
        if ct
            .as_deref()
            .map(|c| !c.to_lowercase().starts_with("image/"))
            .unwrap_or(true)
        {
            return Err(AppError::bad_request(
                "INVALID_IMAGE",
                "Berkas harus berupa gambar",
            ));
        }
        let data = field
            .bytes()
            .await
            .map_err(|_| AppError::bad_request("INVALID_IMAGE", "Gagal membaca berkas"))?;
        if data.is_empty() {
            return Err(AppError::bad_request("INVALID_IMAGE", "Berkas foto kosong"));
        }
        if data.len() > max {
            return Err(AppError::bad_request(
                "INVALID_IMAGE",
                format!("Foto terlalu besar (maks {} MB)", max / (1024 * 1024)),
            ));
        }
        return Ok((data.to_vec(), ct));
    }
    Err(AppError::malformed())
}

#[derive(Debug)]
enum ReceiptOcrError {
    Unreadable,
}

async fn extract_text(
    path: &Path,
    cfg: &crate::config::ReceiptConfig,
) -> Result<String, ReceiptOcrError> {
    let bin = cfg.tesseract_bin.clone();
    let langs = cfg.tesseract_langs.clone();
    let psm = cfg.psm.clone();
    let img = path.to_path_buf();
    let timeout_secs = cfg.timeout_seconds.max(5);
    let dur = Duration::from_secs(timeout_secs);

    let task = tokio::task::spawn_blocking(move || {
        Command::new(&bin)
            .arg(&img)
            .arg("stdout")
            .arg("-l")
            .arg(&langs)
            .arg("--psm")
            .arg(&psm)
            .stdin(Stdio::null())
            .output()
    });

    let joined = match tokio_timeout(dur, task).await {
        Ok(j) => j,
        Err(_) => {
            tracing::warn!(
                "OCR struk gagal: tesseract timeout setelah {}s",
                timeout_secs
            );
            return Err(ReceiptOcrError::Unreadable);
        }
    };
    let out = match joined {
        Ok(Ok(out)) => out,
        Ok(Err(e)) => {
            tracing::warn!("OCR struk gagal: tesseract tidak tersedia: {}", e);
            return Err(ReceiptOcrError::Unreadable);
        }
        Err(_) => {
            tracing::warn!("OCR struk gagal: tesseract terinterupsi");
            return Err(ReceiptOcrError::Unreadable);
        }
    };
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        let tail = tail_chars(err.trim(), 400);
        tracing::warn!(
            "OCR struk gagal: tesseract exit {}: {}",
            out.status
                .code()
                .map(|c| c.to_string())
                .unwrap_or_else(|| "?".to_string()),
            tail
        );
        return Err(ReceiptOcrError::Unreadable);
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

fn tail_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let skip = s.chars().count().saturating_sub(max);
    s.chars().skip(skip).collect()
}

fn extension_for(content_type: Option<&str>) -> &'static str {
    match content_type.unwrap_or_default().to_lowercase().as_str() {
        "image/png" => ".png",
        "image/webp" => ".webp",
        _ => ".jpg",
    }
}

fn unreadable() -> AppError {
    AppError::unprocessable_code(
        "RECEIPT_UNREADABLE",
        "Struk tidak terbaca. Pastikan foto tajam, tegak, dan seluruh nominal terlihat.",
    )
}

fn service_unavailable() -> AppError {
    AppError::service_unavailable_code("OCR_UNAVAILABLE", "Layanan pembacaan struk tidak tersedia")
}

// ---------- Preprocessor (Java ReceiptImagePreprocessor parity) ----------

struct ReceiptImagePreprocessor;

impl ReceiptImagePreprocessor {
    const MAX_WIDTH: u32 = 1600;
    const MIN_WIDTH: u32 = 900;
    const MAX_PIXELS: u64 = 24_000_000;

    fn preprocess(source: &Path, target_png: &Path) -> bool {
        match Self::preprocess_inner(source, target_png) {
            Ok(v) => v,
            Err(e) => {
                tracing::debug!(%e, "pra-pemrosesan struk gagal – tetap pakai gambar asli");
                false
            }
        }
    }

    fn preprocess_inner(
        source: &Path,
        target_png: &Path,
    ) -> Result<bool, Box<dyn std::error::Error>> {
        let img = match image::open(source) {
            Ok(i) => i,
            Err(_) => return Ok(false),
        };
        let (w, h) = (img.width(), img.height());
        if w == 0 || h == 0 {
            return Ok(false);
        }
        let (tw, th) = Self::target_dims(w, h);
        let resized = if tw != w || th != h {
            img.resize_exact(tw, th, image::imageops::FilterType::Triangle)
        } else {
            img
        };
        let gray = Self::to_gray(&resized);
        let stretched = Self::stretch_contrast(&gray);
        let out: image::GrayImage =
            image::ImageBuffer::from_vec(tw, th, stretched).ok_or("buffer size mismatch")?;
        out.save(target_png)?;
        Ok(true)
    }

    fn target_dims(width: u32, height: u32) -> (u32, u32) {
        let mut factor = 1.0f64;
        let pixels = (width as u64).saturating_mul(height as u64);
        if pixels > Self::MAX_PIXELS {
            factor = ((Self::MAX_PIXELS as f64) / (pixels as f64)).sqrt();
        }
        let wf = width as f64 * factor;
        if wf > Self::MAX_WIDTH as f64 {
            factor = (Self::MAX_WIDTH as f64) / (width as f64);
        } else if wf < Self::MIN_WIDTH as f64 && width < Self::MIN_WIDTH {
            factor = ((Self::MIN_WIDTH as f64) / (width as f64) * 2.0)
                .min((Self::MAX_WIDTH as f64) / (width as f64));
        }
        if (factor - 1.0).abs() < 0.01 {
            return (width, height);
        }
        (
            ((width as f64) * factor).round().max(1.0) as u32,
            ((height as f64) * factor).round().max(1.0) as u32,
        )
    }

    fn to_gray(img: &image::DynamicImage) -> Vec<u8> {
        img.to_rgb8()
            .pixels()
            .map(|p| {
                let r = p[0] as f64;
                let g = p[1] as f64;
                let b = p[2] as f64;
                (0.299 * r + 0.587 * g + 0.114 * b)
                    .round()
                    .clamp(0.0, 255.0) as u8
            })
            .collect()
    }

    fn stretch_contrast(gray: &[u8]) -> Vec<u8> {
        let mut hist = [0u64; 256];
        for &v in gray {
            hist[v as usize] += 1;
        }
        let total = gray.len() as u64;
        let mut low = 0u8;
        let mut high = 255u8;
        let mut cum = 0u64;
        for (v, &count) in hist.iter().enumerate() {
            cum += count;
            if cum >= (total as f64 * 0.02) as u64 {
                low = v as u8;
                break;
            }
        }
        cum = 0;
        for (v, &count) in hist.iter().enumerate().rev() {
            cum += count;
            if cum >= (total as f64 * 0.02) as u64 {
                high = v as u8;
                break;
            }
        }
        if (high as i32 - low as i32) < 40 {
            return gray.to_vec();
        }
        let scale = 255.0f64 / ((high as f64) - (low as f64));
        gray.iter()
            .map(|&v| (((v as f64 - low as f64) * scale).round().clamp(0.0, 255.0)) as u8)
            .collect()
    }
}

// ---------- Parser (Java ReceiptParser parity) ----------

pub(crate) const MAX_AMOUNT: i64 = 999_999_999_999;

#[derive(Debug, Clone, Default)]
pub(crate) struct Extracted {
    pub amount: Option<i64>,
    pub date: Option<NaiveDate>,
    pub merchant: Option<String>,
    pub confidence: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Kind {
    NoneK(bool),
    Ignore(bool),
    Change(bool),
    Subtotal(bool),
    Grand(bool),
    Discount(bool),
    Fee(bool),
    Payment(bool),
    Tendered(bool),
    Strict(bool),
    Weak(bool),
}

impl Kind {
    fn strong_only(self) -> bool {
        match self {
            Kind::NoneK(s)
            | Kind::Ignore(s)
            | Kind::Change(s)
            | Kind::Subtotal(s)
            | Kind::Grand(s)
            | Kind::Discount(s)
            | Kind::Fee(s)
            | Kind::Payment(s)
            | Kind::Tendered(s)
            | Kind::Strict(s)
            | Kind::Weak(s) => s,
        }
    }
}

#[derive(Default)]
struct Acc {
    grand: Option<i64>,
    weak: Option<i64>,
    subtotal: Option<i64>,
    payment: Option<i64>,
    tendered: Option<i64>,
    change: Option<i64>,
    fallback: Option<i64>,
    partial_lo: Option<i64>,
    partial_hi: Option<i64>,
    fee: i64,
    disc: i64,
    strict: Vec<i64>,
}

impl Acc {
    fn add(&mut self, kind: Kind, v: i64) {
        match kind {
            Kind::Grand(_) => self.grand = Some(v),
            Kind::Strict(_) => self.strict.push(v),
            Kind::Weak(_) => self.weak = Some(v),
            Kind::Subtotal(_) => self.subtotal = Some(v),
            Kind::Fee(_) => self.fee += v,
            Kind::Discount(_) => self.disc += v,
            Kind::Payment(_) => self.payment = Some(v),
            Kind::Tendered(_) => self.tendered = Some(self.tendered.map_or(v, |c| c.max(v))),
            Kind::Change(_) => self.change = Some(v),
            _ => {}
        }
    }
}

fn re(pat: &str) -> Regex {
    Regex::new(&format!("(?i){pat}")).unwrap()
}

struct Patterns {
    total_word: Regex,
    subtotal: Regex,
    grand: Regex,
    weak_word: Regex,
    qualified: Regex,
    change: Regex,
    ignore: Regex,
    discount: Regex,
    fee: Regex,
    payment: Regex,
    tendered: Regex,
    partial: Regex,
    paren_tax: Regex,
    section_keyword: Regex,
    merchant_skip: Regex,
    currency_mark: Regex,
    token: Regex,
    thousands: Regex,
    ocr_num: Regex,
    time: Regex,
    iso_date: Regex,
    num_date: Regex,
    name_date: Regex,
}

impl Patterns {
    fn new() -> Self {
        let total = "t[o0]t[a4][l1i|!]";
        Self {
            total_word: re(&format!(r"(?<![a-z]){total}(?![a-z])")),
            subtotal: re(&format!(r"(?<![a-z])sub\s*[-.]?\s*{total}")),
            grand: re(&format!(
                r"grand\s*{total}|(?<![a-z]){total}\s*(bayar|pembayaran|tagihan|akhir|harus|amount|due)(?![a-z])|(harus|jumlah)\s*(di)?bayar|amount\s*due"
            )),
            weak_word: re(r"(?<![a-z])(jumlah|net{1,2}o?|amount)(?![a-z])"),
            qualified: re(r"(?<![a-z])(incl\w*|inc|termasuk|setelah|sesudah|after|dgn|dengan)(?![a-z])"),
            change: re(r"(?<![a-z])(k[eo][mn]?bali\w*|change)(?![a-z])"),
            ignore: re(r"(?<![a-z])(saldo|balance|serah|voucher|poin)|hemat"),
            discount: re(r"(?<![a-z])(diskon|discount|disc(?![a-z])|promo|potongan)"),
            fee: re(r"(?<![a-z])(pb1|pbl?i|pb2|ppn|pajak|service|servis|charge(?![a-z])|tax(?![a-z])|vat(?![a-z])|administrasi)"),
            payment: re(r"(?<![a-z])(qris|[aou]ris|debit|credit|ovo|gopay|go-?pay|shopee?pay|dana|linkaja|e-?money|transfer)(?![a-z])"),
            tendered: re(r"(?<![a-z])(tunai|tuna[l1!|]|tuna(?=[\s:;=.,]*(?:rp)?[\s\d.,]+$)|cash|uang|bayar|dibayar|paid|payment|pembayaran)(?![a-z])"),
            partial: Regex::new(r"(?<![\dA-Za-z])(\d{1,3})[.,](\d{1,2})(?![\dA-Za-z%])").unwrap(),
            paren_tax: re(r"\([^)]*(ppn|pajak|tax|vat|pb1|pb2|service)[^)]*\)"),
            section_keyword: re(r"(rincian|detail|keterangan|item|qty|telp|tlp|^hp|^no\.?\s*struk|fax|wc:|tunai\b.*\()"),
            merchant_skip: re(r"(?<![a-z])(total|jumlah|net{1,2}o?|amount|kembali|change|diskon|discount|promo|ppn|vat|tax|saldo|balance|serah)"),
            currency_mark: re(r"(?<![a-z])(rp|idr|rub)(?![a-z])"),
            token: Regex::new(r"(?<![\dA-Za-z])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\dA-Za-z%])").unwrap(),
            thousands: Regex::new(r"\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?").unwrap(),
            ocr_num: Regex::new(r"(?<![A-Za-z])[\dOo][\dOo.,]*[\dOo](?![A-Za-z])").unwrap(),
            time: Regex::new(r"\d{1,2}:\d{2}").unwrap(),
            iso_date: Regex::new(r"(\d{4})-(\d{1,2})-(\d{1,2})").unwrap(),
            num_date: Regex::new(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})").unwrap(),
            name_date: Regex::new(r"(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})").unwrap(),
        }
    }
}

fn is_match(r: &Regex, s: &str) -> bool {
    r.is_match(s).unwrap_or(false)
}

fn max_opt(cur: Option<i64>, cand: i64) -> Option<i64> {
    Some(cur.map_or(cand, |c| c.max(cand)))
}

pub(crate) fn parse(ocr_text: &str) -> Extracted {
    if ocr_text.trim().is_empty() {
        return Extracted::default();
    }
    let p = Patterns::new();
    let lines: Vec<String> = ocr_text
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect();
    if lines.is_empty() {
        return Extracted::default();
    }

    let mut acc = Acc::default();
    let mut pending_kind = Kind::NoneK(true);
    let mut pending_left: i32 = 0;

    for raw in &lines {
        let t = normalize(raw, &p);
        let carry = pending_left > 0;
        if carry {
            pending_left -= 1;
        }
        let kind = classify(&t, &p);
        if matches!(kind, Kind::NoneK(_)) {
            let mut consumed = false;
            if carry
                && value_only(&t, &p)
                && !dateish(&t, &p)
                && let Some(v) = line_value(&t, pending_kind.strong_only(), &p)
            {
                acc.add(pending_kind, v);
                pending_left = 0;
                consumed = true;
            }
            if !consumed && let Some(f) = line_value(&t, true, &p) {
                acc.fallback = max_opt(acc.fallback, f);
            }
            continue;
        }

        pending_left = 0;
        let total_like = matches!(kind, Kind::Grand(_) | Kind::Strict(_) | Kind::Weak(_));
        let value_text = if total_like {
            p.paren_tax.replace_all(&t, " ").to_string()
        } else {
            t.clone()
        };
        if let Some(v) = line_value(&value_text, kind.strong_only(), &p) {
            acc.add(kind, v);
            continue;
        }
        if matches!(kind, Kind::Grand(_) | Kind::Strict(_)) {
            for cap in p.partial.captures_iter(&value_text).flatten() {
                let g2 = cap.get(2).map(|m| m.as_str()).unwrap_or("");
                let scale: i64 = if g2.len() == 1 { 100 } else { 10 };
                if let Ok(lo) = format!("{}{}", cap.get(1).unwrap().as_str(), g2).parse::<i64>() {
                    acc.partial_lo = Some(lo * scale);
                    acc.partial_hi = Some(lo * scale + scale - 1);
                }
            }
        }
        let has_number = is_match(&p.token, &t);
        let carryable = matches!(
            kind,
            Kind::Grand(_) | Kind::Strict(_) | Kind::Subtotal(_) | Kind::Payment(_)
        ) || (!has_number
            && matches!(
                kind,
                Kind::Change(_) | Kind::Fee(_) | Kind::Discount(_) | Kind::Tendered(_)
            ));
        if carryable {
            pending_kind = kind;
            pending_left = 3;
        }
    }

    let expected = acc.subtotal.and_then(|sub| {
        let e = sub + acc.fee - acc.disc;
        if (1..=MAX_AMOUNT).contains(&e) {
            Some(e)
        } else {
            None
        }
    });
    let tendered_net = match (acc.tendered, acc.change) {
        (Some(t), Some(c)) if t > c => Some(t - c),
        _ => None,
    };

    let mut amount: Option<i64> = None;
    let mut amount_confidence: i32 = 0;
    let mut low_evidence = false;

    let mut primary = acc.grand;
    if primary.is_none() && !acc.strict.is_empty() {
        primary = if let Some(e) = expected {
            if acc.strict.contains(&e) {
                Some(e)
            } else {
                acc.strict.last().copied()
            }
        } else {
            acc.strict.last().copied()
        };
    }
    let mut base = 40;
    if primary.is_none() && acc.weak.is_some() {
        primary = acc.weak;
        base = 30;
    }

    let mut partial_used = false;
    let mut partial_pick: Option<i64> = None;
    if primary.is_none()
        && let (Some(lo), Some(hi)) = (acc.partial_lo, acc.partial_hi)
    {
        let tax_d = tax_derived(&acc, lo, hi);
        let evidence = [expected, tendered_net, acc.payment, tax_d];
        let mut hits = 0;
        for c in evidence.iter().flatten() {
            if *c >= lo && *c <= hi && (partial_pick != Some(*c)) {
                partial_pick = Some(*c);
                hits += 1;
            }
        }
        if hits != 1 {
            partial_pick = None;
        }
        let other_evidence = expected.is_some() || tendered_net.is_some() || acc.payment.is_some();
        partial_used = partial_pick.is_some() || !other_evidence;
    }

    if let Some(pri) = primary {
        amount = Some(pri);
        amount_confidence = base;
        let by_rate = rate_validated(&acc);
        if let Some(br) = by_rate.filter(|br| *br != pri && confusable(pri, *br)) {
            amount = Some(br);
            amount_confidence += 10;
        } else {
            amount_confidence += corroborate(pri, &acc, tendered_net, expected);
        }
    } else if partial_used {
        if let Some(pick) = partial_pick {
            amount = Some(pick);
            amount_confidence = 50;
        } else if let (Some(lo), Some(hi)) = (acc.partial_lo, acc.partial_hi) {
            amount = Some(lo + (hi - lo + 1) / 2);
            amount_confidence = 25;
            low_evidence = true;
        }
    } else if let Some(pay) = acc.payment {
        amount = Some(pay);
        amount_confidence = 35;
        if count_eq(pay, &[tendered_net, expected]) >= 1 {
            amount_confidence += 10;
        }
    } else if let Some(tn) = tendered_net {
        amount = Some(tn);
        amount_confidence = 35;
        if count_eq(tn, &[expected]) >= 1 {
            amount_confidence += 10;
        }
    } else if let Some(e) = expected {
        amount = Some(e);
        amount_confidence = 30;
    } else if let Some(t) = acc.tendered {
        amount = Some(t);
        amount_confidence = 20;
        low_evidence = true;
    } else if let Some(f) = acc.fallback {
        amount = Some(f);
        amount_confidence = 15;
        low_evidence = true;
    }

    let date = find_date(&lines, &p);
    let merchant = find_merchant(&lines, &p);

    let mut confidence = 0;
    if amount.is_some() {
        confidence += amount_confidence;
    }
    if date.is_some() {
        confidence += 20;
    }
    if merchant.is_some() {
        confidence += 20;
    }
    if lines.len() >= 5 {
        confidence += 20;
    }
    if amount.is_some() && low_evidence {
        confidence = confidence.min(55);
    }

    Extracted {
        amount,
        date,
        merchant,
        confidence: confidence.min(100),
    }
}

fn corroborate(primary: i64, acc: &Acc, tendered_net: Option<i64>, expected: Option<i64>) -> i32 {
    if count_eq(primary, &[acc.payment, tendered_net, expected]) >= 1 {
        return 10;
    }
    if let Some(alt) = alternative(primary, acc.payment, tendered_net, expected) {
        let _ = alt;
        return 10;
    }
    if acc.fee == 0 && acc.disc == 0 && rate_inferred(primary, acc.subtotal).is_some() {
        return 10;
    }
    0
}

fn count_eq(a: i64, evidence: &[Option<i64>]) -> i32 {
    evidence.iter().flatten().filter(|e| **e == a).count() as i32
}

fn alternative(
    primary: i64,
    payment: Option<i64>,
    tendered_net: Option<i64>,
    expected: Option<i64>,
) -> Option<i64> {
    for a in [payment, tendered_net, expected].into_iter().flatten() {
        if a != primary && count_eq(a, &[payment, tendered_net, expected]) >= 2 {
            return Some(a);
        }
    }
    for a in [payment, tendered_net].into_iter().flatten() {
        if digit_similar(primary, a) {
            return Some(a);
        }
    }
    if payment.is_none()
        && tendered_net.is_none()
        && let Some(e) = expected
        && digit_similar(primary, e)
    {
        return Some(e);
    }
    None
}

fn digit_similar(a: i64, b: i64) -> bool {
    let x = a.to_string();
    let y = b.to_string();
    if x.len() != y.len() {
        return false;
    }
    let mut diff = 0;
    for (cx, cy) in x.chars().zip(y.chars()) {
        if cx != cy {
            diff += 1;
            if diff > 1 {
                return false;
            }
        }
    }
    diff == 1
}

const CONFUSABLE_PAIRS: &[(char, char)] = &[
    ('3', '9'),
    ('3', '8'),
    ('0', '8'),
    ('0', '6'),
    ('0', '9'),
    ('1', '7'),
    ('5', '6'),
    ('5', '8'),
    ('6', '8'),
    ('2', '7'),
    ('4', '9'),
    ('3', '5'),
    ('6', '9'),
];

fn confusable(a: i64, b: i64) -> bool {
    if !digit_similar(a, b) {
        return false;
    }
    let x = a.to_string();
    let y = b.to_string();
    for (cx, cy) in x.chars().zip(y.chars()) {
        if cx != cy {
            return CONFUSABLE_PAIRS
                .iter()
                .any(|(p, q)| (*p == cx && *q == cy) || (*p == cy && *q == cx));
        }
    }
    false
}

const TAX_RATES: &[f64] = &[0.05, 0.10, 0.11, 0.12, 0.15, 0.155, 0.1655];
const SINGLE_RATES: &[f64] = &[0.05, 0.10, 0.11, 0.12, 0.15];

fn rate_validated(acc: &Acc) -> Option<i64> {
    let sub = acc.subtotal?;
    if acc.fee < 100 || acc.disc != 0 {
        return None;
    }
    for r in TAX_RATES {
        if ((acc.fee as f64) - (sub as f64 * r).round()).abs() <= 50.0 {
            return Some(sub + acc.fee);
        }
    }
    None
}

fn rate_inferred(primary: i64, subtotal: Option<i64>) -> Option<i64> {
    let sub = subtotal?;
    let mut found: Option<i64> = None;
    for r in SINGLE_RATES {
        let cand = ((sub as f64) * (1.0 + r)).round() as i64;
        if cand == primary {
            return None;
        }
        if confusable(primary, cand) {
            if found.is_some() && found != Some(cand) {
                return None;
            }
            found = Some(cand);
        }
    }
    found
}

fn tax_derived(acc: &Acc, lo: i64, hi: i64) -> Option<i64> {
    if acc.fee < 100 || acc.disc != 0 {
        return None;
    }
    let mut found: Option<i64> = None;
    for r in SINGLE_RATES {
        let total = ((acc.fee as f64) / r).round() as i64 + acc.fee;
        if total >= lo && total <= hi {
            if found.is_some() && found != Some(total) {
                return None;
            }
            found = Some(total);
        }
    }
    found
}

fn normalize(raw: &str, p: &Patterns) -> String {
    let mut s = Regex::new(r"(?<=\d)[.,]\s*-+(?!\d)")
        .unwrap()
        .replace_all(raw, "")
        .to_string();
    s = Regex::new(r"(?i)(?<![a-z])(rp|idr)\.?\s*(?=\d)")
        .unwrap()
        .replace_all(&s, "$1 ")
        .to_string();
    s = p
        .ocr_num
        .replace_all(&s, |caps: &fancy_regex::Captures<'_>| {
            let g = caps.get(0).unwrap().as_str();
            let has_digit = g.chars().any(|c| c.is_ascii_digit());
            if has_digit {
                g.replace(['O', 'o'], "0")
            } else {
                g.to_string()
            }
        })
        .to_string();
    s = Regex::new(r"(?<=\d[.,])\s+(?=\d{3}(?!\d))")
        .unwrap()
        .replace_all(&s, "")
        .to_string();
    s = Regex::new(r"(?<=\d)\s+(?=[.,]\d{3}(?!\d))")
        .unwrap()
        .replace_all(&s, "")
        .to_string();
    Regex::new(r"\s+")
        .unwrap()
        .replace_all(&s, " ")
        .trim()
        .to_string()
}

fn classify(t: &str, p: &Patterns) -> Kind {
    let total = is_match(&p.total_word, t);
    let qualified = total && is_match(&p.qualified, t);
    if is_match(&p.change, t) {
        return Kind::Change(true);
    }
    if !qualified && is_match(&p.ignore, t) {
        return Kind::Ignore(true);
    }
    if is_match(&p.subtotal, t) {
        return Kind::Subtotal(false);
    }
    if is_match(&p.grand, t) {
        return Kind::Grand(false);
    }
    if !qualified && is_match(&p.discount, t) {
        return Kind::Discount(true);
    }
    if !qualified && is_match(&p.fee, t) {
        return Kind::Fee(true);
    }
    if is_match(&p.payment, t) {
        return Kind::Payment(true);
    }
    if is_match(&p.tendered, t) {
        return Kind::Tendered(true);
    }
    if total {
        return Kind::Strict(false);
    }
    if is_match(&p.weak_word, t) {
        return Kind::Weak(false);
    }
    Kind::NoneK(true)
}

fn line_value(t: &str, strong_only: bool, p: &Patterns) -> Option<i64> {
    let currency = is_match(&p.currency_mark, t);
    let mut result: Option<i64> = None;
    for cap in p.token.captures_iter(t).flatten() {
        let token = cap.get(1).unwrap().as_str();
        let Some(v) = to_rupiah(token) else { continue };
        let strong = p.thousands.is_match(token).unwrap_or(false) || (currency && v >= 100);
        if strong || (!strong_only && v >= 1000) {
            result = Some(v);
        }
    }
    result
}

fn value_only(t: &str, p: &Patterns) -> bool {
    let stripped = p.currency_mark.replace_all(t, "");
    !stripped.chars().any(|c| c.is_alphabetic())
}

fn dateish(t: &str, p: &Patterns) -> bool {
    is_match(&p.iso_date, t)
        || is_match(&p.num_date, t)
        || is_match(&p.name_date, t)
        || is_match(&p.time, t)
}

fn to_rupiah(token: &str) -> Option<i64> {
    let id_group = Regex::new(r"^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$").unwrap();
    let en_group = Regex::new(r"^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$").unwrap();
    let value: i64 = if id_group.is_match(token).unwrap_or(false) {
        token
            .split(',')
            .next()
            .unwrap_or("")
            .replace('.', "")
            .parse()
            .ok()?
    } else if en_group.is_match(token).unwrap_or(false) {
        token
            .split('.')
            .next()
            .unwrap_or("")
            .replace(',', "")
            .parse()
            .ok()?
    } else {
        let d: f64 = token.replace(',', ".").parse().ok()?;
        if !d.is_finite() {
            return None;
        }
        d.round() as i64
    };
    if (1..=MAX_AMOUNT).contains(&value) {
        Some(value)
    } else {
        None
    }
}

fn find_date(lines: &[String], p: &Patterns) -> Option<NaiveDate> {
    let today = Local::now().date_naive();
    for line in lines {
        if let Ok(Some(cap)) = p.iso_date.captures(line) {
            let y = cap.get(1)?.as_str().parse().ok()?;
            let m = cap.get(2)?.as_str().parse().ok()?;
            let d = cap.get(3)?.as_str().parse().ok()?;
            if let Some(date) = valid_date(y, m, d, today) {
                return Some(date);
            }
        }
        if let Ok(Some(cap)) = p.num_date.captures(line) {
            let a: i32 = cap.get(1)?.as_str().parse().ok()?;
            let b: i32 = cap.get(2)?.as_str().parse().ok()?;
            let mut y: i32 = cap.get(3)?.as_str().parse().ok()?;
            if y < 100 {
                y += 2000;
            }
            let (day, month) = if b > 12 && a <= 12 {
                (b as u32, a as u32)
            } else {
                (a as u32, b as u32)
            };
            if let Some(date) = valid_date(y, month, day, today) {
                return Some(date);
            }
        }
        if let Ok(Some(cap)) = p.name_date.captures(line) {
            let day: u32 = cap.get(1)?.as_str().parse().ok()?;
            let month = month_num(cap.get(2)?.as_str())?;
            let year: i32 = cap.get(3)?.as_str().parse().ok()?;
            if let Some(date) = valid_date(year, month, day, today) {
                return Some(date);
            }
        }
    }
    None
}

fn valid_date(y: i32, m: u32, d: u32, today: NaiveDate) -> Option<NaiveDate> {
    let date = NaiveDate::from_ymd_opt(y, m, d)?;
    let min = NaiveDate::from_ymd_opt(2000, 1, 1)?;
    let max = today.checked_add_signed(ChronoDuration::days(1))?;
    if date < min || date > max {
        None
    } else {
        Some(date)
    }
}

fn month_num(s: &str) -> Option<u32> {
    let k = s.to_lowercase();
    let k = &k[..k.len().min(3)];
    Some(match k {
        "jan" => 1,
        "feb" => 2,
        "mar" => 3,
        "apr" => 4,
        "mei" | "may" => 5,
        "jun" => 6,
        "jul" => 7,
        "agu" | "aug" => 8,
        "sep" => 9,
        "okt" | "oct" => 10,
        "nov" => 11,
        "des" | "dec" => 12,
        _ => return None,
    })
}

fn find_merchant(lines: &[String], p: &Patterns) -> Option<String> {
    for line in lines.iter().take(20) {
        let letters = line.chars().filter(|c| c.is_alphabetic()).count();
        if letters < 3 {
            continue;
        }
        let digits = line.chars().filter(|c| c.is_ascii_digit()).count();
        if digits > letters || dateish(line, p) {
            continue;
        }
        if is_match(&p.merchant_skip, line) || is_match(&p.section_keyword, line) {
            continue;
        }
        if is_match(&p.currency_mark, line) && is_match(&p.token, line) {
            continue;
        }
        let cleaned = Regex::new(r"\s+")
            .unwrap()
            .replace_all(line.trim(), " ")
            .trim()
            .chars()
            .take(60)
            .collect::<String>();
        if !cleaned.is_empty() {
            return Some(cleaned);
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn empty_text_yields_nothing() {
        let e = parse("");
        assert!(e.amount.is_none());
        assert!(e.date.is_none());
        assert!(e.merchant.is_none());
        assert_eq!(e.confidence, 0);
        assert!(parse("   \n  ").amount.is_none());
    }

    #[test]
    fn total_keyword_drives_amount() {
        let e = parse(
            "WARUNG KOPI NUSANTARA\nJalan Melati 12\n24/10/2026  14:32\nKopi Susu 18.000\nRoti Bakar 27.000\nTOTAL\nRp 45.000\n",
        );
        assert_eq!(e.amount, Some(45000));
        assert_eq!(e.date, NaiveDate::from_ymd_opt(2026, 10, 24));
        assert_eq!(e.merchant.as_deref(), Some("WARUNG KOPI NUSANTARA"));
        assert!(e.confidence >= 60);
    }

    #[test]
    fn jumlah_keyword_indonesian() {
        let e = parse("JUMLAH 120.500,-\nTUNAI 120.500,-");
        assert_eq!(e.amount, Some(120500));
    }

    #[test]
    fn change_line_is_excluded() {
        let e = parse("TOKO ABC\nTOTAL 45.000\nTUNAI 100.000\nKEMBALI 55.000\n");
        assert_eq!(e.amount, Some(45000));
    }

    #[test]
    fn misread_grand_total_corrected_by_subtotal_sum_and_payment() {
        let e = parse(
            "Kopi Calf Jatiwarna\nTanggal : 27-10-2026 11:39\nEs Kopi Calf Premium 2x @20.000 40.000\nDimsum Mentai 1x @23.000 23.000\nSubtotal : 63.000\nPB1 : 6.300\nGrand Total : 69.900\nQris : 69.300\n",
        );
        assert_eq!(e.amount, Some(69300));
    }

    #[test]
    fn misread_grand_total_corrected_by_sum_without_payment_line() {
        let e =
            parse("KEDAI KOPI\n27-10-2026\nSubtotal : 63.000\nPB1 : 6.300\nGrand Total : 69.900\n");
        assert_eq!(e.amount, Some(69300));
    }

    #[test]
    fn consistent_receipt_keeps_grand_total_and_boosts_confidence() {
        let e = parse(
            "KEDAI KOPI\nSubtotal : 63.000\nPB1 : 6.300\nGrand Total : 69.300\nQris : 69.300\n",
        );
        assert_eq!(e.amount, Some(69300));
        assert!(e.confidence >= 90);
    }

    #[test]
    fn discount_receipt_skips_sum_correction_but_payment_corroborates() {
        // Java: payment corroborates (count(primary,payment,tenderedNet,expected)>=1)? expected=77000, primary=77000 -> +10
        let e = parse(
            "TOKO DISKON\nSubtotal : 80.000\nDiskon : 10.000\nPB1 : 7.000\nGrand Total : 77.000\nQRIS : 70.000\n",
        );
        assert_eq!(e.amount, Some(77000));
    }

    #[test]
    fn large_mismatch_not_touched() {
        let e = parse(
            "TOKO\nSubtotal : 80.000\nDiskon : 10.000\nPB1 : 7.000\nGrand Total : 77.000\nQRIS : 75.000\n",
        );
        assert_eq!(e.amount, Some(77000));
    }

    #[test]
    fn partial_total_without_evidence_midpoint_low_confidence() {
        let e = parse("TOTAL 191,4");
        assert_eq!(e.amount, Some(191450));
        assert!(e.confidence <= 55);
    }

    #[test]
    fn partial_completed_by_unique_payment() {
        let e = parse("Grand Total 191,4\nQRIS 191.475");
        assert_eq!(e.amount, Some(191475));
    }

    #[test]
    fn real_beepos_broken_total_resolves_via_evidence() {
        let e = parse(
            "DO berepos\nCafe Bee\nSubtotal 172, 500\n8 Pajak = 18,975\nTotal 191,41,\nFe TUNAI 200,000.\n= Kenbalian 8,525\n",
        );
        assert_eq!(e.amount, Some(191475));
    }
}
