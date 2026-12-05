use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use crate::config::RateLimitConfig;
use crate::error::AppError;

const EMAIL_WINDOW: Duration = Duration::from_secs(15 * 60);

struct Window {
    start: Instant,
    used: u32,
}

struct EmailState {
    attempts: Window,
    next_allowed_at: Instant,
    failures: u32,
}

/// Limiter percobaan login, mengikuti aturan Java: bucket IP 20/menit, bucket email 5/15 menit,
/// dan delay progresif per-email setelah gagal. State in-memory per instance (ADR-009).
pub struct LoginRateLimiter {
    config: RateLimitConfig,
    ips: Mutex<HashMap<String, Window>>,
    emails: Mutex<HashMap<String, EmailState>>,
}

impl LoginRateLimiter {
    pub fn new(config: RateLimitConfig) -> Self {
        Self {
            config,
            ips: Mutex::new(HashMap::new()),
            emails: Mutex::new(HashMap::new()),
        }
    }

    pub fn assert_allowed(
        &self,
        client_ip: &str,
        email: &str,
        action: &str,
    ) -> Result<(), AppError> {
        if !self.config.enabled {
            return Ok(());
        }
        let now = Instant::now();
        {
            let mut ips = self.ips.lock().unwrap_or_else(|e| e.into_inner());
            let window = ips.entry(client_ip.to_string()).or_insert(Window {
                start: now,
                used: 0,
            });
            if now.duration_since(window.start) >= Duration::from_secs(60) {
                window.start = now;
                window.used = 0;
            }
            if window.used >= self.config.ip_per_minute {
                return Err(AppError::rate_limited(
                    60,
                    "Terlalu banyak percobaan dari jaringan ini. Coba lagi nanti.",
                ));
            }
            window.used += 1;
        }

        if email.trim().is_empty() {
            return Ok(());
        }
        let key = format!("{}#{}", email.trim().to_lowercase(), action);
        let mut emails = self.emails.lock().unwrap_or_else(|e| e.into_inner());
        let state = emails.entry(key).or_insert(EmailState {
            attempts: Window {
                start: now,
                used: 0,
            },
            next_allowed_at: Instant::now()
                .checked_sub(Duration::from_secs(1))
                .unwrap_or(now),
            failures: 0,
        });
        if now.duration_since(state.attempts.start) >= EMAIL_WINDOW {
            state.attempts.start = now;
            state.attempts.used = 0;
        }
        if state.attempts.used >= self.config.email_per_window {
            let remaining = EMAIL_WINDOW.saturating_sub(now.duration_since(state.attempts.start));
            let seconds = remaining.as_secs().max(1);
            return Err(AppError::rate_limited(
                seconds,
                format!("Terlalu banyak percobaan {action} untuk email ini. Coba lagi nanti."),
            ));
        }
        state.attempts.used += 1;
        if now < state.next_allowed_at {
            let seconds = state.next_allowed_at.duration_since(now).as_secs().max(1);
            return Err(AppError::rate_limited(
                seconds,
                "Tunggu beberapa detik sebelum mencoba lagi.",
            ));
        }
        Ok(())
    }

    pub fn record_failure(&self, email: &str, action: &str) {
        if !self.config.enabled || email.trim().is_empty() {
            return;
        }
        let key = format!("{}#{}", email.trim().to_lowercase(), action);
        let mut emails = self.emails.lock().unwrap_or_else(|e| e.into_inner());
        let state = emails.entry(key).or_insert(EmailState {
            attempts: Window {
                start: Instant::now(),
                used: 0,
            },
            next_allowed_at: Instant::now()
                .checked_sub(Duration::from_secs(1))
                .unwrap_or_else(Instant::now),
            failures: 0,
        });
        state.failures = state.failures.saturating_add(1).min(10);
        let base = self.config.delay_base_ms;
        let max = base.max(self.config.delay_max_ms);
        let shift = (state.failures.saturating_sub(1)).min(20);
        let delay = base.saturating_mul(1u64 << shift).min(max);
        state.next_allowed_at = if delay == 0 {
            Instant::now()
                .checked_sub(Duration::from_secs(1))
                .unwrap_or_else(Instant::now)
        } else {
            Instant::now() + Duration::from_millis(delay)
        };
    }

    pub fn record_success(&self, email: &str, action: &str) {
        if !self.config.enabled || email.trim().is_empty() {
            return;
        }
        let key = format!("{}#{}", email.trim().to_lowercase(), action);
        let mut emails = self.emails.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(state) = emails.get_mut(&key) {
            state.failures = 0;
            state.next_allowed_at = Instant::now()
                .checked_sub(Duration::from_secs(1))
                .unwrap_or_else(Instant::now);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> RateLimitConfig {
        RateLimitConfig {
            enabled: true,
            ip_per_minute: 2,
            email_per_window: 2,
            delay_base_ms: 0,
            delay_max_ms: 0,
        }
    }

    #[test]
    fn ip_limit_returns_rate_limited_with_retry_after() {
        let limiter = LoginRateLimiter::new(config());
        limiter
            .assert_allowed("1.2.3.4", "a@b.com", "login")
            .unwrap();
        limiter
            .assert_allowed("1.2.3.4", "a@b.com", "login")
            .unwrap();
        let err = limiter
            .assert_allowed("1.2.3.4", "a@b.com", "login")
            .unwrap_err();
        assert_eq!(err.code, "RATE_LIMITED");
        assert_eq!(err.retry_after_seconds, Some(60));
    }

    #[test]
    fn success_resets_progressive_delay() {
        let limiter = LoginRateLimiter::new(config());
        limiter.record_failure("a@b.com", "login");
        limiter.record_success("a@b.com", "login");
        assert!(
            limiter
                .assert_allowed("9.9.9.9", "a@b.com", "login")
                .is_ok()
        );
    }
}
