use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode};
use http::header;
use serde_json::Value;
use tower::ServiceExt;

fn test_config() -> pet_api::config::Config {
    pet_api::config::Config {
        db: pet_api::config::DbConfig {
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
        rate_limit: pet_api::config::RateLimitConfig {
            enabled: false,
            ip_per_minute: 20,
            email_per_window: 5,
            delay_base_ms: 0,
            delay_max_ms: 0,
        },
        receipt: pet_api::config::ReceiptConfig {
            tesseract_bin: "tesseract".into(),
            tesseract_langs: "ind+eng".into(),
            psm: "6".into(),
            timeout_seconds: 25,
            max_image_bytes: 1024,
            debug_return_ocr_text: false,
        },
    }
}

fn router() -> axum::Router {
    let pool = sqlx::postgres::PgPoolOptions::new()
        .max_connections(1)
        .connect_lazy("postgres://test:test@localhost/test")
        .unwrap();
    pet_api::build_router(&test_config(), &pool)
}

async fn json(res: axum::response::Response) -> Value {
    let b = to_bytes(res.into_body(), usize::MAX).await.unwrap();
    serde_json::from_slice(&b).unwrap()
}

#[tokio::test]
async fn health_public() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/api/v1/health")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(json(res).await["status"], "UP");
}

#[tokio::test]
async fn protected_401() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/api/v1/me")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    let v = json(res).await;
    assert_eq!(v["code"], "UNAUTHORIZED");
}

#[tokio::test]
async fn method_not_allowed_405() {
    let res = router()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/health")
                .header("x-xsrf-token", "t")
                .header("cookie", "XSRF-TOKEN=t")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(json(res).await["code"], "METHOD_NOT_ALLOWED");
}

#[tokio::test]
async fn malformed_json_400() {
    let res = router()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/login")
                .header(header::CONTENT_TYPE, "application/json")
                .header("x-xsrf-token", "t")
                .header("cookie", "XSRF-TOKEN=t")
                .body(Body::from("{bad"))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::BAD_REQUEST);
    assert_eq!(json(res).await["code"], "MALFORMED_REQUEST");
}

#[tokio::test]
async fn csrf_403() {
    let res = router()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri("/api/v1/auth/login")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FORBIDDEN);
    assert_eq!(json(res).await["code"], "FORBIDDEN");
}

#[tokio::test]
async fn openapi_docs_public() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/v3/api-docs")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(
        res.headers().get(header::CONTENT_TYPE).unwrap(),
        "application/json"
    );
    let v = json(res).await;
    assert!(v["paths"]["/api/v1/health"].is_object());
    assert!(v["paths"]["/api/v1/auth/login"].is_object());
}

#[tokio::test]
async fn swagger_ui_public() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/swagger-ui.html")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let ct = res
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(ct.contains("text/html"));
    let body = String::from_utf8(
        to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap();
    assert!(body.contains("swagger-initializer.js"));
    assert!(body.contains("swagger-ui-bundle.js"));
}

#[tokio::test]
async fn swagger_ui_asset_public() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/swagger-ui/swagger-ui.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let ct = res
        .headers()
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(ct.contains("text/css"));
}

#[tokio::test]
async fn actuator_subpath_public() {
    let res = router()
        .oneshot(
            Request::builder()
                .uri("/actuator/health/liveness")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(json(res).await["status"], "UP");
}
