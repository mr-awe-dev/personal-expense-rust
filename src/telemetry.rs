use std::env;
use std::sync::{Arc, OnceLock};

use opentelemetry::KeyValue;
use opentelemetry::global;
use opentelemetry::metrics::{Counter, Histogram, Meter};
use opentelemetry_otlp::{MetricExporter, SpanExporter};
use opentelemetry_sdk::Resource;
use opentelemetry_sdk::metrics::SdkMeterProvider;
use opentelemetry_sdk::trace::SdkTracerProvider;

const DEFAULT_SERVICE_NAME: &str = "personal-expense-rust";

static METRICS: OnceLock<Arc<RequestMetrics>> = OnceLock::new();

pub struct RequestMetrics {
    duration: Histogram<f64>,
    count: Counter<u64>,
}

impl RequestMetrics {
    fn new(meter: Meter) -> Self {
        Self {
            duration: meter
                .f64_histogram("http.server.request.duration")
                .with_description("Latensi request HTTP dalam detik")
                .with_unit("s")
                .build(),
            count: meter
                .u64_counter("http.server.request.count")
                .with_description("Jumlah request HTTP yang selesai")
                .build(),
        }
    }

    pub fn record(&self, latency_seconds: f64, method: &str, status: u16, route: &str) {
        let attributes = [
            KeyValue::new("http.request.method", method.to_string()),
            KeyValue::new("http.response.status_code", status as i64),
            KeyValue::new("http.route", route.to_string()),
        ];
        self.duration.record(latency_seconds, &attributes);
        self.count.add(1, &attributes);
    }
}

pub fn metrics() -> Option<Arc<RequestMetrics>> {
    METRICS.get().cloned()
}

pub struct Telemetry {
    tracer_provider: SdkTracerProvider,
    meter_provider: SdkMeterProvider,
}

impl Telemetry {
    pub fn shutdown(&self) {
        if let Err(error) = self.tracer_provider.shutdown() {
            tracing::warn!(%error, "gagal shutdown tracer provider");
        }
        if let Err(error) = self.meter_provider.shutdown() {
            tracing::warn!(%error, "gagal shutdown meter provider");
        }
    }
}

fn disabled() -> bool {
    let explicitly_disabled = env::var("OTEL_SDK_DISABLED")
        .map(|value| value.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    if explicitly_disabled {
        return true;
    }
    env::var("OTEL_EXPORTER_OTLP_ENDPOINT")
        .map(|value| value.trim().is_empty())
        .unwrap_or(true)
}

pub fn init() -> Option<Telemetry> {
    if disabled() {
        return None;
    }

    let service_name =
        env::var("OTEL_SERVICE_NAME").unwrap_or_else(|_| DEFAULT_SERVICE_NAME.to_string());
    let resource = Resource::builder().with_service_name(service_name).build();

    let span_exporter = match SpanExporter::builder().with_http().build() {
        Ok(exporter) => exporter,
        Err(error) => {
            tracing::warn!(%error, "gagal membuat OTLP span exporter");
            return None;
        }
    };
    let tracer_provider = SdkTracerProvider::builder()
        .with_batch_exporter(span_exporter)
        .with_resource(resource.clone())
        .build();
    global::set_tracer_provider(tracer_provider.clone());

    let metric_exporter = match MetricExporter::builder().with_http().build() {
        Ok(exporter) => exporter,
        Err(error) => {
            tracing::warn!(%error, "gagal membuat OTLP metric exporter");
            return None;
        }
    };
    let meter_provider = SdkMeterProvider::builder()
        .with_periodic_exporter(metric_exporter)
        .with_resource(resource)
        .build();
    global::set_meter_provider(meter_provider.clone());

    let meter = global::meter(DEFAULT_SERVICE_NAME);
    let _ = METRICS.set(Arc::new(RequestMetrics::new(meter)));

    Some(Telemetry {
        tracer_provider,
        meter_provider,
    })
}
