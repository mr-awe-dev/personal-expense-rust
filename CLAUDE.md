# personal-expense

Instruksi utama project ada di `AGENTS.md` — seluruh isinya adalah bagian dari memory ini.

@AGENTS.md

## Memory permanen (.agent/)

Index memory project ada di `.agent/README.md` (sesuai langkah 1 "Mandatory workflow" di atas).
Semua dokumen lain di `.agent/` (`testing.md`, `known-issues.md`, `decisions.md`, dst.) adalah
referensi on-demand: baca hanya yang relevan dengan tugas saat ini, jangan membaca semuanya.

Aturan kunci yang sering luput:

- API verifikasi selalu dari dalam `api/` (`mvn -B -ntp verify`); web via
  `pnpm --filter @pet/web typecheck|lint|test|build:check`.
- Setelah ubah endpoint: regenerasi `pnpm --filter @pet/web api:generate` dan commit hasil
  generated-nya apa adanya (`docs/openapi.json` + `web/src/api/generated`).
- Jangan pernah membuka/menyimpan `infra/.env`, `infra/backups/*`, atau nilai rahasia apa pun.
- Setelah perubahan berarti, sinkronkan dokumen `.agent/*.md` yang relevan.
