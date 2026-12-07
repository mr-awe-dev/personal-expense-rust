use axum::extract::Request;
use axum::middleware::Next;
use axum::response::Response;
use http::{HeaderName, HeaderValue};
use std::env;
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tracing::Instrument;
use uuid::Uuid;

use crate::telemetry;

const HEADER_NAME: &str = "x-request-id";
const DEFAULT_SLOW_THRESHOLD_MS: u64 = 500;
static SLOW_THRESHOLD: OnceLock<Duration> = OnceLock::new();

#[derive(Clone, Copy, Debug)]
pub struct LoggedUserId(pub Uuid);

fn parse_slow_threshold(value: Option<String>) -> Duration {
    value
        .and_then(|raw| raw.trim().parse::<u64>().ok())
        .filter(|ms| *ms > 0)
        .map(Duration::from_millis)
        .unwrap_or_else(|| Duration::from_millis(DEFAULT_SLOW_THRESHOLD_MS))
}

fn slow_threshold() -> Duration {
    *SLOW_THRESHOLD.get_or_init(|| parse_slow_threshold(env::var("SLOW_REQUEST_THRESHOLD_MS").ok()))
}

fn is_slow(latency: Duration) -> bool {
    latency >= slow_threshold()
}

fn route_template(path: &str) -> String {
    path.split('/')
        .map(|segment| {
            let is_id = !segment.is_empty()
                && (segment.chars().all(|value| value.is_ascii_digit())
                    || Uuid::parse_str(segment).is_ok());
            if is_id { ":id" } else { segment }
        })
        .collect::<Vec<_>>()
        .join("/")
}

/// ID klien diterima hanya bila ASCII `[A-Za-z0-9_-]` dengan panjang 1..=64.
fn is_valid_request_id(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
}

/// Korelasi request: pakai `X-Request-Id` masuk bila valid; selain itu buat UUID v7.
/// ID selalu dikembalikan di respons dan dicatat sebagai field span tracing.
/// `user_id` direkam kemudian oleh middleware authz bila sesi terautentikasi.
pub async fn request_id(mut request: Request, next: Next) -> Response {
    let started = Instant::now();
    let method = request.method().clone();
    let path = request.uri().path().to_string();

    let inbound = request
        .headers()
        .get(HEADER_NAME)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| is_valid_request_id(value))
        .map(str::to_string);

    let request_id = inbound.unwrap_or_else(|| Uuid::now_v7().to_string());

    if let Ok(value) = HeaderValue::from_str(&request_id) {
        request
            .headers_mut()
            .insert(HeaderName::from_static(HEADER_NAME), value);
    }

    let span = tracing::info_span!(
        "request",
        request_id = %request_id,
        user_id = tracing::field::Empty
    );
    let mut response = next.run(request).instrument(span).await;

    let latency = started.elapsed();
    let latency_ms = latency.as_millis() as u64;
    let status = response.status();
    let user_id = response
        .extensions()
        .get::<LoggedUserId>()
        .map(|value| value.0.to_string())
        .unwrap_or_else(|| "anonymous".to_string());

    if let Some(metrics) = telemetry::metrics() {
        metrics.record(
            latency.as_secs_f64(),
            method.as_str(),
            status.as_u16(),
            &route_template(&path),
        );
    }

    if is_slow(latency) {
        tracing::warn!(
            request_id = %request_id,
            user_id = %user_id,
            method = %method,
            path = %path,
            status = %status,
            latency_ms,
            slow = true,
            "request completed"
        );
    } else {
        tracing::info!(
            request_id = %request_id,
            user_id = %user_id,
            method = %method,
            path = %path,
            status = %status,
            latency_ms,
            slow = false,
            "request completed"
        );
    }

    if let Ok(value) = HeaderValue::from_str(&request_id) {
        response
            .headers_mut()
            .insert(HeaderName::from_static(HEADER_NAME), value);
    }

    response
}

#[cfg(test)]
mod tests {
    use super::is_slow;
    use super::is_valid_request_id;
    use super::parse_slow_threshold;
    use super::route_template;
    use std::time::Duration;

    #[test]
    fn accepts_ascii_alphanumeric_underscore_and_dash() {
        assert!(is_valid_request_id("req-123_ABC"));
        assert!(is_valid_request_id("a"));
        assert!(is_valid_request_id(&"x".repeat(64)));
    }

    #[test]
    fn rejects_blank_invalid_characters_and_oversized_ids() {
        assert!(!is_valid_request_id(""));
        assert!(!is_valid_request_id("   "));
        assert!(!is_valid_request_id("req 123"));
        assert!(!is_valid_request_id("req/123"));
        assert!(!is_valid_request_id("reké"));
        assert!(!is_valid_request_id(&"x".repeat(65)));
    }

    #[test]
    fn slow_threshold_is_inclusive_at_five_hundred_ms() {
        assert!(!is_slow(Duration::ZERO));
        assert!(!is_slow(Duration::from_millis(499)));
        assert!(is_slow(Duration::from_millis(500)));
        assert!(is_slow(Duration::from_millis(501)));
    }

    #[test]
    fn slow_threshold_env_is_validated() {
        assert_eq!(
            parse_slow_threshold(Some("250".to_string())),
            Duration::from_millis(250)
        );
        assert_eq!(
            parse_slow_threshold(Some("0".to_string())),
            Duration::from_millis(500)
        );
        assert_eq!(
            parse_slow_threshold(Some("abc".to_string())),
            Duration::from_millis(500)
        );
        assert_eq!(parse_slow_threshold(None), Duration::from_millis(500));
    }

    #[test]
    fn route_template_normalizes_numeric_and_uuid_segments() {
        assert_eq!(
            route_template("/api/v1/transactions/550e8400-e29b-41d4-a716-446655440000"),
            "/api/v1/transactions/:id"
        );
        assert_eq!(
            route_template("/api/v1/categories/42"),
            "/api/v1/categories/:id"
        );
        assert_eq!(
            route_template("/api/v1/transactions"),
            "/api/v1/transactions"
        );
    }
}
