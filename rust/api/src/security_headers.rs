use axum::Router;
use http::{HeaderName, HeaderValue};
use tower_http::set_header::SetResponseHeaderLayer;

/// Kebijakan CSP identik dengan `SecurityConfig.CSP` Java.
pub const CSP: &str = "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; form-action 'self'";

const HSTS: &str = "max-age=31536000; includeSubDomains";

fn header_layer(name: &'static str, value: &'static str) -> SetResponseHeaderLayer<HeaderValue> {
    SetResponseHeaderLayer::overriding(
        HeaderName::from_static(name),
        HeaderValue::from_static(value),
    )
}

/// Tambahkan header keamanan statis. HSTS hanya bila diaktifkan konfigurasi.
pub fn apply<S>(router: Router<S>, hsts_enabled: bool) -> Router<S>
where
    S: Clone + Send + Sync + 'static,
{
    let router = router
        .layer(header_layer("content-security-policy", CSP))
        .layer(header_layer("x-frame-options", "DENY"))
        .layer(header_layer("x-content-type-options", "nosniff"))
        .layer(header_layer("referrer-policy", "no-referrer"));

    if hsts_enabled {
        router.layer(header_layer("strict-transport-security", HSTS))
    } else {
        router
    }
}
