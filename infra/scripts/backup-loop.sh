#!/bin/sh
set -eu

INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"

echo "Loop backup mulai (tiap ${INTERVAL} detik). Tekan Ctrl+C untuk berhenti."

while true; do
  if /bin/sh /scripts/backup.sh "${PGDATABASE:-expense}"; then
    :
  else
    echo "[$(date -u +%FT%TZ)] Backup gagal; coba lagi pada siklus berikutnya" >&2
  fi
  sleep "$INTERVAL"
done