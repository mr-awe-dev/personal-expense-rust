#!/bin/sh
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
RESTORE_DB="${RESTORE_DB:-}"

if [ "$#" -ne 1 ]; then
  echo "Usage: RESTORE_DB=<nama-db-uji> restore.sh <nama-file>  contoh: restore.sh pg-20260101T000000Z.dump.age" >&2
  exit 1
fi

if [ -z "$RESTORE_DB" ]; then
  echo "RESTORE_DB wajib diisi. Restore ke database kosong untuk uji, bukan ke database produksi." >&2
  exit 1
fi

if [ "$RESTORE_DB" = "${PGDATABASE:-expense}" ] && [ "${ALLOW_DESTRUCTIVE_RESTORE:-0}" != "1" ]; then
  echo "Menolak restore ke database aktif '$RESTORE_DB'. Set ALLOW_DESTRUCTIVE_RESTORE=1 bila benar-benar dimaksudkan." >&2
  exit 1
fi

SEALED="$BACKUP_DIR/$1"
[ -f "$SEALED" ] || { echo "Berkas tidak ditemukan: $SEALED" >&2; exit 1; }

KEY_FILE="${AGE_IDENTITY_FILE:-/backups/backup.key}"
[ -f "$KEY_FILE" ] || { echo "Kunci privat tidak ditemukan: $KEY_FILE" >&2; exit 1; }

PLAIN="$(mktemp /tmp/restore.XXXXXX.dump)"
trap 'rm -f "$PLAIN"' EXIT

echo "[$(date -u +%FT%TZ)] Membuka arsip $1"
age --decrypt --identity "$KEY_FILE" --output "$PLAIN" "$SEALED"

echo "[$(date -u +%FT%TZ)] Memulihkan ke database $RESTORE_DB"
dropdb --if-exists --force "$RESTORE_DB"
createdb "$RESTORE_DB"
pg_restore --no-owner --no-privileges --dbname "$RESTORE_DB" "$PLAIN"
echo "[$(date -u +%FT%TZ)] Selesai"