use axum::Json;
use axum::response::{IntoResponse, Response};
use http::{HeaderValue, StatusCode, header};
use serde::Serialize;

/// Amplop error wire-compatible dengan `ApiError` Java. `fieldErrors` dihilangkan saat `None`.
#[derive(Debug, Serialize)]
pub struct ApiError {
    pub code: String,
    pub message: String,
    #[serde(rename = "fieldErrors", skip_serializing_if = "Option::is_none")]
    pub field_errors: Option<Vec<FieldError>>,
}

#[derive(Debug, Serialize)]
pub struct FieldError {
    pub field: String,
    pub message: String,
}

/// Error domain yang dipetakan ke status HTTP + kode error seragam.
#[derive(Debug)]
pub struct AppError {
    pub status: StatusCode,
    pub code: String,
    pub message: String,
    pub retry_after_seconds: Option<u64>,
    pub field_errors: Option<Vec<FieldError>>,
}

#[allow(dead_code)]
impl AppError {
    fn new(status: StatusCode, code: &str, message: impl Into<String>) -> Self {
        Self {
            status,
            code: code.to_string(),
            message: message.into(),
            retry_after_seconds: None,
            field_errors: None,
        }
    }

    pub fn not_found(message: impl Into<String>) -> Self {
        Self::new(StatusCode::NOT_FOUND, "NOT_FOUND", message)
    }

    pub fn method_not_allowed(message: impl Into<String>) -> Self {
        Self::new(
            StatusCode::METHOD_NOT_ALLOWED,
            "METHOD_NOT_ALLOWED",
            message,
        )
    }

    pub fn conflict(message: impl Into<String>) -> Self {
        Self::new(StatusCode::CONFLICT, "CONFLICT", message)
    }

    pub fn unprocessable(message: impl Into<String>) -> Self {
        Self::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "UNPROCESSABLE_ENTITY",
            message,
        )
    }

    pub fn bad_request(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            code: code.into(),
            message: message.into(),
            retry_after_seconds: None,
            field_errors: None,
        }
    }

    pub fn unauthorized(message: impl Into<String>) -> Self {
        Self::new(StatusCode::UNAUTHORIZED, "UNAUTHORIZED", message)
    }

    pub fn forbidden(message: impl Into<String>) -> Self {
        Self::new(StatusCode::FORBIDDEN, "FORBIDDEN", message)
    }

    pub fn rate_limited(retry_after_seconds: u64, message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::TOO_MANY_REQUESTS,
            code: "RATE_LIMITED".to_string(),
            message: message.into(),
            retry_after_seconds: Some(retry_after_seconds),
            field_errors: None,
        }
    }

    pub fn validation(field_errors: Vec<FieldError>) -> Self {
        Self {
            status: StatusCode::BAD_REQUEST,
            code: "VALIDATION_ERROR".to_string(),
            message: "Data tidak valid".to_string(),
            retry_after_seconds: None,
            field_errors: if field_errors.is_empty() {
                None
            } else {
                Some(field_errors)
            },
        }
    }

    pub fn malformed() -> Self {
        Self::malformed_with_message("Permintaan tidak dapat dibaca")
    }

    pub fn malformed_with_message(message: impl Into<String>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, "MALFORMED_REQUEST", message)
    }

    pub fn payload_too_large() -> Self {
        Self::payload_too_large_with_message("Berkas melebihi batas ukuran")
    }

    pub fn payload_too_large_with_message(message: impl Into<String>) -> Self {
        Self::new(StatusCode::PAYLOAD_TOO_LARGE, "PAYLOAD_TOO_LARGE", message)
    }

    pub fn unprocessable_code(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::UNPROCESSABLE_ENTITY,
            code: code.into(),
            message: message.into(),
            retry_after_seconds: None,
            field_errors: None,
        }
    }

    pub fn service_unavailable_code(code: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            status: StatusCode::SERVICE_UNAVAILABLE,
            code: code.into(),
            message: message.into(),
            retry_after_seconds: None,
            field_errors: None,
        }
    }

    pub fn internal() -> Self {
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            "INTERNAL_ERROR",
            "Terjadi kesalahan pada server",
        )
    }
}

impl std::fmt::Display for AppError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for AppError {}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        if self.status.is_server_error() {
            tracing::error!(
                code = %self.code,
                message = %self.message,
                "respons server error"
            );
        }
        let body = ApiError {
            code: self.code,
            message: self.message,
            field_errors: self.field_errors,
        };
        let mut response = (self.status, Json(body)).into_response();
        if let Some(seconds) = self.retry_after_seconds
            && let Ok(value) = HeaderValue::from_str(&seconds.to_string())
        {
            response.headers_mut().insert(header::RETRY_AFTER, value);
        }
        response
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::to_bytes;

    async fn json_body(response: Response) -> serde_json::Value {
        let bytes = to_bytes(response.into_body(), usize::MAX)
            .await
            .expect("body harus terbaca");
        serde_json::from_slice(&bytes).expect("body harus JSON")
    }

    #[tokio::test]
    async fn not_found_has_code_and_message_without_field_errors() {
        let response = AppError::not_found("Endpoint tidak ditemukan").into_response();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        let value = json_body(response).await;
        assert_eq!(value["code"], "NOT_FOUND");
        assert_eq!(value["message"], "Endpoint tidak ditemukan");
        assert!(value.get("fieldErrors").is_none());
    }

    #[tokio::test]
    async fn validation_includes_field_errors() {
        let response = AppError::validation(vec![FieldError {
            field: "amount".to_string(),
            message: "harus diisi".to_string(),
        }])
        .into_response();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        let value = json_body(response).await;
        assert_eq!(value["code"], "VALIDATION_ERROR");
        assert_eq!(value["message"], "Data tidak valid");
        assert_eq!(value["fieldErrors"][0]["field"], "amount");
        assert_eq!(value["fieldErrors"][0]["message"], "harus diisi");
    }

    #[tokio::test]
    async fn rate_limited_sets_retry_after() {
        let response = AppError::rate_limited(60, "Terlalu banyak permintaan").into_response();
        assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
        assert_eq!(response.headers()[header::RETRY_AFTER], "60");
        let value = json_body(response).await;
        assert_eq!(value["code"], "RATE_LIMITED");
    }

    #[tokio::test]
    async fn empty_validation_omits_field_errors() {
        let response = AppError::validation(Vec::new()).into_response();
        let value = json_body(response).await;
        assert!(value.get("fieldErrors").is_none());
    }
}
