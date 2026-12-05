use std::sync::Arc;

use sqlx::PgPool;

use crate::config::Config;
use crate::rate_limiter::LoginRateLimiter;

/// State bersama untuk semua handler Rust. Dibangun sekali di `main` dan dibagikan lewat `State`.
#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Arc<Config>,
    pub limiter: Arc<LoginRateLimiter>,
}
