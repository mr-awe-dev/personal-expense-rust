use axum::extract::Request;
use axum::middleware::Next;
use axum::response::Response;
use http::{HeaderName, HeaderValue};
use tracing::Instrument;
use uuid::Uuid;

const HEADER_NAME: &str = "x-request-id";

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

    if let Ok(value) = HeaderValue::from_str(&request_id) {
        response
            .headers_mut()
            .insert(HeaderName::from_static(HEADER_NAME), value);
    }

    response
}

#[cfg(test)]
mod tests {
    use super::is_valid_request_id;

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
}
