use std::any::Any;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use http::{Extensions, HeaderMap, HeaderName, HeaderValue, Method, StatusCode, Version, header};
use serde_json::{Value, json};
use tower_http::catch_panic::CatchPanicLayer;
use tower_http::compression::CompressionLayer;
use tower_http::cors::CorsLayer;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::trace::{DefaultMakeSpan, DefaultOnResponse, OnResponse, TraceLayer};
use tracing::{Level, Span};
use tracing_subscriber::EnvFilter;

pub mod auth;
pub mod backup;
pub mod budget;
pub mod category;
pub mod cli;
pub mod closing;
pub mod config;
pub mod db;
pub mod error;
pub mod extract;
pub mod me;
pub mod rate_limiter;
pub mod receipt;
pub mod request_id;
pub mod security_headers;
pub mod session;
pub mod state;
pub mod summary;
pub mod today;
pub mod transaction;

use crate::config::Config;
use crate::error::AppError;
use crate::state::AppState;

const COMPRESSIBLE_MIME: [&str; 6] = [
    "application/json",
    "text/html",
    "text/css",
    "application/javascript",
    "text/javascript",
    "image/svg+xml",
];

const OPENAPI_JSON: &str = include_str!("../../../docs/openapi.json");

fn java_compression_predicate(
    _: StatusCode,
    _: Version,
    headers: &HeaderMap,
    _: &Extensions,
) -> bool {
    headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.split(';').next())
        .map(str::trim)
        .is_some_and(|m| COMPRESSIBLE_MIME.contains(&m))
}

pub async fn main_entry() -> ExitCode {
    let _ = dotenvy::dotenv();
    init_tracing();
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            tracing::error!("{e}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), Box<dyn std::error::Error>> {
    let config = Config::from_env()?;
    let pool = db::connect(&config.db).await?;
    db::ensure_schema(&pool)
        .await
        .map_err(std::io::Error::other)?;
    if let Some(argv) = cli::cli_command_from_env() {
        let code = cli::run(&config, &pool, argv).await;
        std::process::exit(code);
    }
    tracing::info!(port = config.server_port, "memulai pet-api");
    let app = build_router(&config, &pool);
    let listener = tokio::net::TcpListener::bind(("0.0.0.0", config.server_port)).await?;
    tracing::info!(address = %listener.local_addr()?, "server siap");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

pub fn init_tracing() {
    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    let json = std::env::var("LOG_FORMAT").is_ok_and(|v| v.eq_ignore_ascii_case("json"));
    if json {
        tracing_subscriber::fmt()
            .with_env_filter(filter)
            .json()
            .init();
    } else {
        tracing_subscriber::fmt().with_env_filter(filter).init();
    }
}

#[derive(Clone, Debug)]
struct SlowOnResponse {
    threshold: Duration,
    inner: DefaultOnResponse,
}

impl<B> OnResponse<B> for SlowOnResponse {
    fn on_response(self, response: &Response<B>, latency: Duration, span: &Span) {
        if latency >= self.threshold {
            tracing::warn!(parent: span, latency_ms = latency.as_millis() as u64, status = %response.status(), slow = true, "slow request");
        }
        self.inner.on_response(response, latency, span);
    }
}

pub fn build_router(config: &Config, pool: &sqlx::PgPool) -> Router {
    let state = AppState {
        pool: pool.clone(),
        config: Arc::new(config.clone()),
        limiter: Arc::new(crate::rate_limiter::LoginRateLimiter::new(
            config.rate_limit.clone(),
        )),
    };
    let router = Router::new()
        .route("/api/v1/health", get(health))
        .route("/actuator/health", get(health))
        .route("/actuator/health/{*rest}", get(health))
        .route("/v3/api-docs", get(openapi_json))
        .route("/v3/api-docs/{*rest}", get(openapi_json))
        .route("/swagger-ui.html", get(swagger_ui))
        .route("/swagger-ui", get(swagger_ui))
        .route("/swagger-ui/", get(swagger_ui))
        .route("/swagger-ui/{*rest}", get(swagger_ui_asset))
        .route("/api/v1/auth/login", post(auth::login_handler))
        .route("/api/v1/auth/logout", post(auth::logout_handler))
        .route(
            "/api/v1/auth/change-password",
            post(auth::change_password_handler),
        )
        .route(
            "/api/v1/auth/reset-password",
            post(auth::reset_password_handler),
        )
        .route(
            "/api/v1/me",
            get(me::me_handler).patch(me::update_me_handler),
        )
        .route(
            "/api/v1/categories",
            get(category::list_categories_handler).post(category::create_category_handler),
        )
        .route(
            "/api/v1/categories/{id}",
            get(category::get_category_handler)
                .patch(category::update_category_handler)
                .delete(category::delete_category_handler),
        )
        .route("/api/v1/budgets", get(budget::list_budgets_handler))
        .route(
            "/api/v1/budgets/{categoryId}",
            axum::routing::put(budget::upsert_budget_handler).delete(budget::delete_budget_handler),
        )
        .route(
            "/api/v1/transactions",
            get(transaction::list_transactions_handler),
        )
        .route(
            "/api/v1/transactions/{id}",
            get(transaction::get_transaction_handler)
                .put(transaction::upsert_transaction_handler)
                .patch(transaction::update_transaction_handler)
                .delete(transaction::delete_transaction_handler),
        )
        .route("/api/v1/today", get(today::today_handler))
        .route("/api/v1/summary", get(summary::summary_handler))
        .route("/api/v1/summary/table", get(summary::summary_table_handler))
        .route(
            "/api/v1/closings",
            get(closing::list_closings_handler).post(closing::close_period_handler),
        )
        .route(
            "/api/v1/closings/preview",
            get(closing::preview_closings_handler),
        )
        .route(
            "/api/v1/closings/{id}/reopen",
            post(closing::reopen_closing_handler),
        )
        .route(
            "/api/v1/closings/{id}/data",
            delete(closing::delete_closing_data_handler),
        )
        .route(
            "/api/v1/closings/{id}/export.xlsx",
            get(closing::export_closing_xlsx_handler),
        )
        .route(
            "/api/v1/export/backup.json",
            get(backup::export_backup_handler),
        )
        .route("/api/v1/import", post(backup::import_backup_handler))
        .route("/api/v1/receipts/scan", post(receipt::scan_receipt_handler))
        .fallback(fallback)
        .method_not_allowed_fallback(method_not_allowed);
    let router = router.layer(CatchPanicLayer::custom(panic_response));
    let router = match cors_origins(config) {
        Some(o) => router.layer(cors_layer(o)),
        None => router,
    };
    let router = security_headers::apply(router, config.hsts_enabled);
    router
        .layer(axum::middleware::map_response(map_payload_too_large))
        .layer(RequestBodyLimitLayer::new(14 * 1024 * 1024))
        .layer(
            CompressionLayer::new()
                .gzip(true)
                .compress_when(java_compression_predicate),
        )
        .layer(
            TraceLayer::new_for_http()
                .make_span_with(DefaultMakeSpan::new().level(Level::INFO))
                .on_response(SlowOnResponse {
                    threshold: Duration::from_millis(500),
                    inner: DefaultOnResponse::new().level(Level::INFO),
                }),
        )
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            session::authz_middleware,
        ))
        .layer(axum::middleware::from_fn_with_state(
            state.clone(),
            session::csrf_middleware,
        ))
        .layer(axum::middleware::from_fn(request_id::request_id))
        .with_state(state)
}

fn cors_origins(config: &Config) -> Option<Vec<HeaderValue>> {
    let o: Vec<HeaderValue> = config
        .cors_allowed_origins
        .iter()
        .filter_map(|x| HeaderValue::from_str(x).ok())
        .collect();
    (!o.is_empty()).then_some(o)
}

fn cors_layer(origins: Vec<HeaderValue>) -> CorsLayer {
    CorsLayer::new()
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([
            header::CONTENT_TYPE,
            HeaderName::from_static("x-xsrf-token"),
        ])
        .expose_headers([header::CONTENT_DISPOSITION])
        .allow_credentials(true)
        .max_age(Duration::from_secs(3600))
        .allow_origin(origins)
}

#[axum::debug_handler]
async fn health() -> Json<Value> {
    Json(json!({ "status": "UP" }))
}

#[axum::debug_handler]
async fn openapi_json() -> impl IntoResponse {
    ([(header::CONTENT_TYPE, "application/json")], OPENAPI_JSON)
}

#[axum::debug_handler]
async fn swagger_ui() -> impl IntoResponse {
    (
        [(header::CONTENT_TYPE, "text/html; charset=utf-8")],
        SWAGGER_UI_HTML,
    )
}

#[axum::debug_handler]
async fn swagger_ui_asset(axum::extract::Path(path): axum::extract::Path<String>) -> Response {
    match path.as_str() {
        "swagger-ui.css" => (
            [(header::CONTENT_TYPE, "text/css; charset=utf-8")],
            SWAGGER_UI_CSS,
        )
            .into_response(),
        "swagger-ui-bundle.js" => (
            [(
                header::CONTENT_TYPE,
                "application/javascript; charset=utf-8",
            )],
            SWAGGER_UI_BUNDLE_JS,
        )
            .into_response(),
        "swagger-ui-standalone-preset.js" => (
            [(
                header::CONTENT_TYPE,
                "application/javascript; charset=utf-8",
            )],
            SWAGGER_UI_STANDALONE_PRESET_JS,
        )
            .into_response(),
        "swagger-initializer.js" => (
            [(
                header::CONTENT_TYPE,
                "application/javascript; charset=utf-8",
            )],
            SWAGGER_UI_INIT_JS,
        )
            .into_response(),
        _ => AppError::not_found("Endpoint tidak ditemukan").into_response(),
    }
}

const SWAGGER_UI_HTML: &str = r#"<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Personal Expense Tracker API</title>
  <link rel="stylesheet" href="/swagger-ui/swagger-ui.css"/>
  <style>html{box-sizing:border-box;overflow-y:scroll}*,*:before,*:after{box-sizing:inherit}body{margin:0;background:#fafafa}</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="/swagger-ui/swagger-ui-bundle.js"></script>
  <script src="/swagger-ui/swagger-ui-standalone-preset.js"></script>
  <script src="/swagger-ui/swagger-initializer.js"></script>
</body>
</html>"#;

const SWAGGER_UI_INIT_JS: &str = r#"window.onload = () => {
  window.ui = SwaggerUIBundle({
    url: '/v3/api-docs',
    dom_id: '#swagger-ui',
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: 'StandaloneLayout'
  });
};"#;

const SWAGGER_UI_CSS: &str = include_str!("swagger-ui/swagger-ui.css");
const SWAGGER_UI_BUNDLE_JS: &str = include_str!("swagger-ui/swagger-ui-bundle.js");
const SWAGGER_UI_STANDALONE_PRESET_JS: &str =
    include_str!("swagger-ui/swagger-ui-standalone-preset.js");

async fn fallback() -> AppError {
    AppError::not_found("Endpoint tidak ditemukan")
}
#[axum::debug_handler]
async fn method_not_allowed() -> AppError {
    AppError::method_not_allowed("Metode HTTP tidak didukung")
}

fn panic_response(payload: Box<dyn Any + Send>) -> Response {
    let detail = payload
        .downcast_ref::<&str>()
        .map(|v| (*v).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "payload panic tidak dikenal".to_string());
    tracing::error!(detail = %detail, "panic tertangkap di request path");
    AppError::internal().into_response()
}

async fn map_payload_too_large(response: Response) -> Response {
    if response.status() == StatusCode::PAYLOAD_TOO_LARGE {
        return AppError::payload_too_large_with_message("Berkas melebihi batas ukuran")
            .into_response();
    }
    response
}

pub async fn shutdown_signal() {
    let ctrl_c = async {
        match tokio::signal::ctrl_c().await {
            Ok(()) => {}
            Err(e) => {
                tracing::error!(%e, "gagal memasang handler Ctrl+C");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut s) => {
                s.recv().await;
            }
            Err(e) => {
                tracing::error!(%e, "gagal memasang handler SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();
    tokio::select! {
        _ = ctrl_c => tracing::info!("sinyal shutdown diterima"),
        _ = terminate => tracing::info!("sinyal shutdown diterima"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::{Body, to_bytes};
    use tower::ServiceExt;

    async fn body_json(response: Response) -> serde_json::Value {
        let bytes = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    fn test_config() -> Config {
        Config {
            db: crate::config::DbConfig {
                host: "localhost".into(),
                port: 5432,
                name: "test".into(),
                user: "test".into(),
                password: "test".into(),
                pool_max: 1,
                pool_min: 1,
            },
            server_port: 8080,
            session_cookie_secure: false,
            hsts_enabled: true,
            cors_allowed_origins: vec![],
            rate_limit: crate::config::RateLimitConfig {
                enabled: false,
                ip_per_minute: 20,
                email_per_window: 5,
                delay_base_ms: 0,
                delay_max_ms: 0,
            },
            receipt: crate::config::ReceiptConfig {
                tesseract_bin: "tesseract".into(),
                tesseract_langs: "ind+eng".into(),
                psm: "6".into(),
                timeout_seconds: 25,
                max_image_bytes: 1024,
                debug_return_ocr_text: false,
            },
        }
    }
    fn test_router() -> Router {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .max_connections(1)
            .connect_lazy("postgres://test:test@localhost/test")
            .unwrap();
        build_router(&test_config(), &pool)
    }

    #[test]
    fn public_path_policy_matches_java() {
        for path in [
            "/api/v1/health",
            "/api/v1/auth/login",
            "/api/v1/auth/reset-password",
            "/actuator/health",
            "/actuator/health/liveness",
            "/v3/api-docs",
            "/v3/api-docs/swagger-config",
            "/swagger-ui.html",
            "/swagger-ui/index.html",
        ] {
            assert!(crate::session::is_public_path(path), "{path}");
        }
        for path in [
            "/api/v1/me",
            "/api/v1/auth/logout",
            "/api/v1/transactions",
            "/actuator/metrics",
        ] {
            assert!(!crate::session::is_public_path(path), "{path}");
        }
    }

    #[tokio::test]
    async fn public_health_is_accessible_without_session() {
        let app = test_router();
        let response = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/v1/health")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(body_json(response).await["status"], "UP");
    }

    #[tokio::test]
    async fn protected_path_without_session_returns_401_envelope() {
        let app = test_router();
        let response = app
            .oneshot(
                axum::http::Request::builder()
                    .uri("/api/v1/me")
                    .header("x-request-id", "trace-abc_123")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        let value = body_json(response).await;
        assert_eq!(value["code"], "UNAUTHORIZED");
        assert_eq!(value["message"], "Tidak terautentikasi");
    }
}
