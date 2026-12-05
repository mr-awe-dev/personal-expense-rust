use axum::extract::rejection::{FormRejection, JsonRejection, PathRejection, QueryRejection};
use axum::extract::{FromRequest, FromRequestParts, OptionalFromRequest};
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response};
use serde::de::DeserializeOwned;
use std::future::Future;

use crate::error::AppError;

pub struct Json<T>(pub T);

impl<S, T> FromRequest<S> for Json<T>
where
    T: DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = AppError;

    #[allow(clippy::manual_async_fn)]
    fn from_request(
        req: axum::http::Request<axum::body::Body>,
        state: &S,
    ) -> impl Future<Output = Result<Self, Self::Rejection>> + Send {
        async move {
            match <axum::Json<T> as FromRequest<S>>::from_request(req, state).await {
                Ok(value) => Ok(Self(value.0)),
                Err(rejection) => Err(map_json_rejection(rejection)),
            }
        }
    }
}

impl<S, T> OptionalFromRequest<S> for Json<T>
where
    T: DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = AppError;

    #[allow(clippy::manual_async_fn)]
    fn from_request(
        req: axum::http::Request<axum::body::Body>,
        state: &S,
    ) -> impl Future<Output = Result<Option<Self>, Self::Rejection>> + Send {
        async move {
            let headers = req.headers();
            let has_content_type = headers.get(http::header::CONTENT_TYPE).is_some();
            let has_content_length = headers
                .get(http::header::CONTENT_LENGTH)
                .and_then(|v| v.to_str().ok())
                .and_then(|v| v.parse::<u64>().ok())
                .map(|n| n > 0)
                .unwrap_or(false);
            if !has_content_type && !has_content_length {
                return Ok(None);
            }
            match <Json<T> as FromRequest<S>>::from_request(req, state).await {
                Ok(v) => Ok(Some(v)),
                Err(e) => Err(e),
            }
        }
    }
}

impl<T: serde::Serialize> IntoResponse for Json<T> {
    fn into_response(self) -> Response {
        axum::Json(self.0).into_response()
    }
}

pub struct Query<T>(pub T);

impl<S, T> FromRequestParts<S> for Query<T>
where
    T: DeserializeOwned + Send,
    S: Send + Sync,
{
    type Rejection = AppError;

    #[allow(clippy::manual_async_fn)]
    fn from_request_parts(
        parts: &mut Parts,
        state: &S,
    ) -> impl Future<Output = Result<Self, Self::Rejection>> + Send {
        async move {
            match axum::extract::Query::<T>::from_request_parts(parts, state).await {
                Ok(value) => Ok(Self(value.0)),
                Err(rejection) => Err(map_query_rejection(rejection)),
            }
        }
    }
}

pub struct Path<T>(pub T);

impl<S, T> FromRequestParts<S> for Path<T>
where
    T: DeserializeOwned + Send,
    S: Send + Sync,
{
    type Rejection = AppError;

    #[allow(clippy::manual_async_fn)]
    fn from_request_parts(
        parts: &mut Parts,
        state: &S,
    ) -> impl Future<Output = Result<Self, Self::Rejection>> + Send {
        async move {
            match axum::extract::Path::<T>::from_request_parts(parts, state).await {
                Ok(value) => Ok(Self(value.0)),
                Err(rejection) => Err(map_path_rejection(rejection)),
            }
        }
    }
}

fn map_json_rejection(rejection: JsonRejection) -> AppError {
    if rejection.status() == http::StatusCode::PAYLOAD_TOO_LARGE {
        return AppError::payload_too_large_with_message("Berkas melebihi batas ukuran");
    }
    match rejection {
        JsonRejection::JsonDataError(_) => AppError::malformed(),
        JsonRejection::JsonSyntaxError(_) => AppError::malformed(),
        JsonRejection::MissingJsonContentType(_) => AppError::malformed(),
        JsonRejection::BytesRejection(_) => AppError::malformed(),
        _ => AppError::malformed(),
    }
}

fn map_query_rejection(_: QueryRejection) -> AppError {
    AppError::malformed_with_message("Permintaan tidak dapat dibaca")
}

fn map_path_rejection(_: PathRejection) -> AppError {
    AppError::malformed_with_message("Permintaan tidak dapat dibaca")
}

#[allow(dead_code)]
pub struct Form<T>(pub T);

impl<S, T> FromRequest<S> for Form<T>
where
    T: DeserializeOwned,
    S: Send + Sync,
{
    type Rejection = AppError;

    #[allow(clippy::manual_async_fn)]
    fn from_request(
        req: axum::http::Request<axum::body::Body>,
        state: &S,
    ) -> impl Future<Output = Result<Self, Self::Rejection>> + Send {
        async move {
            match <axum::Form<T> as FromRequest<S>>::from_request(req, state).await {
                Ok(value) => Ok(Self(value.0)),
                Err(rejection) => Err(map_form_rejection(rejection)),
            }
        }
    }
}

#[allow(dead_code)]
fn map_form_rejection(rejection: FormRejection) -> AppError {
    match rejection {
        FormRejection::InvalidFormContentType(_) => AppError::malformed(),
        FormRejection::FailedToDeserializeForm(_) => AppError::malformed(),
        FormRejection::FailedToDeserializeFormBody(_) => AppError::malformed(),
        FormRejection::BytesRejection(_) => AppError::malformed(),
        _ => AppError::malformed(),
    }
}
