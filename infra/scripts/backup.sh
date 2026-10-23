#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
PLAIN="$BACKUP_DIR/pg-$STAMP.dump"
SEALED="$PLAIN.age"

mkdir -p "$BACKUP_DIR"
umask 077

echo "[$(date -u +%FT%TZ)] pg_dump mulai"
pg_dump --no-owner --no-privileges --format=custom --file="$PLAIN" "${1:-expense}"
age --encrypt --recipient "$AGE_RECIPIENT" --output "$SEALED" "$PLAIN"
rm -f "$PLAIN"

if [ -n "${RCLONE_REMOTE:-}" ]; then
  rclone copy "$SEALED" "$RCLONE_REMOTE" --transfers=1
  echo "Dikirim ke $RCLONE_REMOTE"
fi

find "$BACKUP_DIR" -maxdepth 1 -name 'pg-*.dump.age' -mtime "+$RETENTION_DAYS" -delete

echo "[$(date -u +%FT%TZ)] pg_dump selesai: $(basename "$SEALED") ($(du -h "$SEALED" | cut -f1))"