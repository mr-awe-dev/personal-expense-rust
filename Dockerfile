FROM rust:1-slim-bookworm AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y \
    build-essential \
    cmake \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Cargo.toml ./
COPY Cargo.lock ./
COPY src ./src
COPY migrations ./migrations
COPY docs/openapi.json ./docs/openapi.json

RUN cargo build --release

FROM debian:bookworm-slim AS runner

RUN apt-get update && apt-get install -y \
    openssl \
    ca-certificates \
    tesseract-ocr \
    tesseract-ocr-ind \
    tesseract-ocr-eng \
    imagemagick \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY --from=builder /app/target/release/pet-api .

EXPOSE 8080

CMD ["./pet-api"]
