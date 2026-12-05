use std::env;

use http::HeaderValue;
use thiserror::Error;

/// Kesalahan konfigurasi startup: nama variabel selalu disebut agar operator tahu apa yang harus
/// diperbaiki. Tidak ada nilai rahasia bawaan.
#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("variabel lingkungan wajib tidak ditemukan atau kosong: {0}")]
    Missing(&'static str),
    #[error("nilai tidak valid untuk {0}: {1}")]
    Invalid(&'static str, String),
}

#[derive(Debug, Clone)]
pub struct DbConfig {
    pub host: String,
    pub port: u16,
    pub name: String,
    pub user: String,
    pub password: String,
    pub pool_max: u32,
    pub pool_min: u32,
}

impl DbConfig {
    /// URL koneksi PostgreSQL dengan kredensial ter-encode persen.
    pub fn database_url(&self) -> String {
        format!(
            "postgres://{}:{}@{}:{}/{}",
            urlencoding::encode(&self.user),
            urlencoding::encode(&self.password),
            self.host,
            self.port,
            self.name
        )
    }
}

#[derive(Debug, Clone)]
pub struct RateLimitConfig {
    pub enabled: bool,
    pub ip_per_minute: u32,
    pub email_per_window: u32,
    pub delay_base_ms: u64,
    pub delay_max_ms: u64,
}

impl RateLimitConfig {
    fn from_env() -> Result<Self, ConfigError> {
        Ok(Self {
            enabled: optional_bool("RATE_LIMIT_ENABLED", true)?,
            ip_per_minute: optional_number("RATE_LIMIT_IP_PER_MINUTE", 20)?,
            email_per_window: optional_number("RATE_LIMIT_EMAIL_PER_WINDOW", 5)?,
            delay_base_ms: optional_number("RATE_LIMIT_DELAY_BASE_MS", 500)?,
            delay_max_ms: optional_number("RATE_LIMIT_DELAY_MAX_MS", 8000)?,
        })
    }
}

#[derive(Debug, Clone)]
pub struct ReceiptConfig {
    pub tesseract_bin: String,
    pub tesseract_langs: String,
    pub psm: String,
    pub timeout_seconds: u64,
    pub max_image_bytes: usize,
    pub debug_return_ocr_text: bool,
}

impl ReceiptConfig {
    fn from_env() -> Result<Self, ConfigError> {
        Ok(Self {
            tesseract_bin: optional_string("TESSERACT_BIN", "tesseract"),
            tesseract_langs: optional_string("TESSERACT_LANGS", "ind+eng"),
            psm: optional_string("TESSERACT_PSM", "6"),
            timeout_seconds: optional_number("TESSERACT_TIMEOUT_SECONDS", 25)?,
            max_image_bytes: optional_number("RECEIPT_MAX_IMAGE_BYTES", 10 * 1024 * 1024)?,
            debug_return_ocr_text: optional_bool("RECEIPT_DEBUG_OCR_TEXT", false)?,
        })
    }
}

#[derive(Debug, Clone)]
pub struct Config {
    pub db: DbConfig,
    pub server_port: u16,
    pub session_cookie_secure: bool,
    pub hsts_enabled: bool,
    pub cors_allowed_origins: Vec<String>,
    pub rate_limit: RateLimitConfig,
    pub receipt: ReceiptConfig,
}

impl Config {
    /// Baca konfigurasi dari lingkungan. Gagal cepat bila ada variabel yang hilang atau tidak valid.
    pub fn from_env() -> Result<Self, ConfigError> {
        let db = DbConfig {
            host: required_string("DB_HOST")?,
            port: required_number("DB_PORT")?,
            name: required_string("DB_NAME")?,
            user: required_string("DB_USER")?,
            password: required_string("DB_PASSWORD")?,
            pool_max: required_number("DB_POOL_MAX")?,
            pool_min: required_number("DB_POOL_MIN")?,
        };
        if db.pool_max == 0 {
            return Err(ConfigError::Invalid(
                "DB_POOL_MAX",
                "harus lebih besar dari 0".to_string(),
            ));
        }
        if db.pool_min > db.pool_max {
            return Err(ConfigError::Invalid(
                "DB_POOL_MIN",
                "tidak boleh lebih besar dari DB_POOL_MAX".to_string(),
            ));
        }

        let cors_allowed_origins = optional_list("CORS_ALLOWED_ORIGINS")?;
        for origin in &cors_allowed_origins {
            HeaderValue::from_str(origin).map_err(|err| {
                ConfigError::Invalid(
                    "CORS_ALLOWED_ORIGINS",
                    format!("origin tidak valid '{origin}': {err}"),
                )
            })?;
        }

        Ok(Self {
            db,
            server_port: optional_number("SERVER_PORT", 8080)?,
            session_cookie_secure: required_bool("SESSION_COOKIE_SECURE")?,
            hsts_enabled: required_bool("HSTS_ENABLED")?,
            cors_allowed_origins,
            rate_limit: RateLimitConfig::from_env()?,
            receipt: ReceiptConfig::from_env()?,
        })
    }
}

fn required_string(name: &'static str) -> Result<String, ConfigError> {
    match env::var(name) {
        Ok(value) if !value.trim().is_empty() => Ok(value),
        Ok(_) | Err(env::VarError::NotPresent) => Err(ConfigError::Missing(name)),
        Err(env::VarError::NotUnicode(_)) => {
            Err(ConfigError::Invalid(name, "nilai bukan UTF-8".to_string()))
        }
    }
}

fn required_number<T>(name: &'static str) -> Result<T, ConfigError>
where
    T: std::str::FromStr,
    T::Err: std::fmt::Display,
{
    let raw = required_string(name)?;
    raw.trim()
        .parse::<T>()
        .map_err(|err| ConfigError::Invalid(name, err.to_string()))
}

fn optional_number<T>(name: &'static str, default: T) -> Result<T, ConfigError>
where
    T: std::str::FromStr,
    T::Err: std::fmt::Display,
{
    match env::var(name) {
        Ok(raw) if !raw.trim().is_empty() => raw
            .trim()
            .parse::<T>()
            .map_err(|err| ConfigError::Invalid(name, err.to_string())),
        Ok(_) | Err(env::VarError::NotPresent) => Ok(default),
        Err(env::VarError::NotUnicode(_)) => {
            Err(ConfigError::Invalid(name, "nilai bukan UTF-8".to_string()))
        }
    }
}

fn optional_bool(name: &'static str, default: bool) -> Result<bool, ConfigError> {
    match env::var(name) {
        Ok(raw) if !raw.trim().is_empty() => match raw.trim().to_ascii_lowercase().as_str() {
            "true" => Ok(true),
            "false" => Ok(false),
            other => Err(ConfigError::Invalid(
                name,
                format!("harus 'true' atau 'false', ditemukan '{other}'"),
            )),
        },
        Ok(_) | Err(env::VarError::NotPresent) => Ok(default),
        Err(env::VarError::NotUnicode(_)) => {
            Err(ConfigError::Invalid(name, "nilai bukan UTF-8".to_string()))
        }
    }
}

fn required_bool(name: &'static str) -> Result<bool, ConfigError> {
    let raw = required_string(name)?;
    match raw.trim().to_ascii_lowercase().as_str() {
        "true" => Ok(true),
        "false" => Ok(false),
        other => Err(ConfigError::Invalid(
            name,
            format!("harus 'true' atau 'false', ditemukan '{other}'"),
        )),
    }
}

fn optional_string(name: &'static str, default: &str) -> String {
    match env::var(name) {
        Ok(raw) if !raw.trim().is_empty() => raw.trim().to_string(),
        _ => default.to_string(),
    }
}

fn optional_list(name: &'static str) -> Result<Vec<String>, ConfigError> {
    match env::var(name) {
        Ok(raw) => Ok(raw
            .split(',')
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(str::to_string)
            .collect()),
        Err(env::VarError::NotPresent) => Ok(Vec::new()),
        Err(env::VarError::NotUnicode(_)) => {
            Err(ConfigError::Invalid(name, "nilai bukan UTF-8".to_string()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const BASE_VARS: [(&str, Option<&str>); 11] = [
        ("DB_HOST", Some("localhost")),
        ("DB_PORT", Some("5432")),
        ("DB_NAME", Some("expense")),
        ("DB_USER", Some("pet")),
        ("DB_PASSWORD", Some("secret")),
        ("DB_POOL_MAX", Some("10")),
        ("DB_POOL_MIN", Some("2")),
        ("SERVER_PORT", Some("8080")),
        ("SESSION_COOKIE_SECURE", Some("false")),
        ("HSTS_ENABLED", Some("true")),
        ("CORS_ALLOWED_ORIGINS", Some("")),
    ];

    fn vars_with(
        overrides: &[(&'static str, Option<&'static str>)],
    ) -> Vec<(&'static str, Option<&'static str>)> {
        let mut vars: Vec<(&'static str, Option<&'static str>)> = BASE_VARS.to_vec();
        for (name, value) in overrides {
            if let Some(entry) = vars.iter_mut().find(|(key, _)| *key == *name) {
                entry.1 = *value;
            } else {
                vars.push((*name, *value));
            }
        }
        vars
    }

    #[test]
    fn missing_variable_error_names_the_variable() {
        temp_env::with_vars(vars_with(&[("DB_HOST", None)]), || {
            let err = Config::from_env().unwrap_err();
            assert!(
                err.to_string().contains("DB_HOST"),
                "error harus menyebut DB_HOST, dapat: {err}"
            );
        });
    }

    #[test]
    fn server_port_defaults_to_8080() {
        temp_env::with_vars(vars_with(&[("SERVER_PORT", None)]), || {
            let config = Config::from_env().unwrap();
            assert_eq!(config.server_port, 8080);
        });
    }

    #[test]
    fn cors_list_trims_and_drops_empty_entries() {
        temp_env::with_vars(
            vars_with(&[(
                "CORS_ALLOWED_ORIGINS",
                Some("  https://a.example , , https://b.example  "),
            )]),
            || {
                let config = Config::from_env().unwrap();
                assert_eq!(
                    config.cors_allowed_origins,
                    vec![
                        "https://a.example".to_string(),
                        "https://b.example".to_string()
                    ]
                );
            },
        );
    }

    #[test]
    fn database_url_percent_encodes_credentials() {
        let db = DbConfig {
            host: "db".to_string(),
            port: 5432,
            name: "expense".to_string(),
            user: "user name".to_string(),
            password: "p@ss:word".to_string(),
            pool_max: 5,
            pool_min: 1,
        };
        assert_eq!(
            db.database_url(),
            "postgres://user%20name:p%40ss%3Aword@db:5432/expense"
        );
    }

    #[test]
    fn rejects_invalid_cors_origin_and_names_the_variable() {
        temp_env::with_vars(
            vars_with(&[("CORS_ALLOWED_ORIGINS", Some("https://exämple.com"))]),
            || {
                let err = Config::from_env().unwrap_err();
                assert!(
                    matches!(err, ConfigError::Invalid("CORS_ALLOWED_ORIGINS", _)),
                    "dapat: {err}"
                );
            },
        );
    }

    #[test]
    fn rejects_zero_pool_max() {
        temp_env::with_vars(vars_with(&[("DB_POOL_MAX", Some("0"))]), || {
            let err = Config::from_env().unwrap_err();
            assert!(
                matches!(err, ConfigError::Invalid("DB_POOL_MAX", _)),
                "dapat: {err}"
            );
        });
    }

    #[test]
    fn rejects_pool_min_greater_than_max() {
        temp_env::with_vars(
            vars_with(&[("DB_POOL_MAX", Some("2")), ("DB_POOL_MIN", Some("3"))]),
            || {
                let err = Config::from_env().unwrap_err();
                assert!(
                    matches!(err, ConfigError::Invalid("DB_POOL_MIN", _)),
                    "dapat: {err}"
                );
            },
        );
    }
}
