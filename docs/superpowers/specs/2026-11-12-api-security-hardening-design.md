# Design — Hardening keamanan API (batch Critical + Auth)

Tanggal: 2026-11-12 · Status: revisi 2 (setelah builder check) — menunggu persetujuan owner
Sumber: audit keamanan 2026-11-12 (4 reviewer paralel + verifikasi ulang manual + builder check)

## 1. Intent & why

Audit menemukan **1 Critical** dan **9 Important** pada API. Critical: repo nested
`api/` (`github.com/mr-awe-dev/personal-expense-api`) **publik** dan sudah mem-push `.env`
berisi kredensial DB Neon produksi + `target/` (jar 100 MB + `jacoco/*.html` berisi source
code penuh). Empat Important sisalah berada di jalur autentikasi: session ID tidak dirotasi
saat login dan dicetak plaintext ke log, rate-limit IP bisa dilewati lewat header
`X-Forwarded-For` milik penyerang, dan ganti password tidak meng-kill session lain.

Owner sudah memilih: privatkan repo + bersihkan index, session idle 24 jam, passkey wajib
biometrik/PIN, dan cakupannya **Critical + Auth** (bukan seluruh Important).

## 2. Facts yang membentuk desain (hasil builder check)

| Fakta | Impact ke desain |
|---|---|
| Produksi: Browser → Cloudflare Pages → **Pages Function** (`functions/api/[[path]].ts`) → container API **publik** (`*.containers.snapdeploy.app`) | Container API bisa diakses langsung → header IP tidak bisa dipercaya tanpa secret bersama |
| Pages Function meneruskan **semua header klien apa adanya** (`functions/api/[[path]].ts:17-18`) | `X-Forwarded-For` di produksi berasal dari penyerang, bukan proxy tepercaya |
| Container API tidak melewati nginx web di topologi Pages |nginx hanya relevan untuk topology web→API langsung |
| `ChangeSessionId` + Spring Session JDBC sudah terbukti bekerja (ada tesnya) | D2 feasible apa adanya |
| `spring.session.timeout` yang dipakai Spring Session, `server.servlet.session.timeout` inert | D8 cukup ubah satu kunci |
| `findByPrincipalName` ada di `FindByIndexNameSessionRepository` (bukan `SessionRepository`), return `Map`, tidak ada `delete(Session)` | D5 pakai SQL mentah yang sudah ada di repo |
| Spring Session JDBC serialisasi attribute via Java serialization | D9 jangan ganti tipe attribute; pakai attribute tambahan |
| `MockHttpServletRequest` default remoteAddr `127.0.0.1` | Tes "peer publik" wajib set remoteAddr eksplisit |
| JaCoCo gate LINE 0,996 / BRANCH 0,979 = rasio aktual | Kode yang kehilangan coverage (mis. `NoopEmailSender.send()`) ** menggagalkan build |

## 3. Goals

1. Kredensial DB tidak lagi bisa dibaca publik; repo `personal-expense-api` jadi private dan
   `.env`/`target/` keluar dari index.
2. Session ID dirotasi saat login dan tidak pernah dicetak mentah ke log.
3. Rate-limit tidak bisa dilewati dengan memalsukan `X-Forwarded-For`.
4. Ganti password mengakhiri session lain milik akun tersebut.
5. Passkey: user verification wajib, origin produksi dicocokkan persis.
6. Tidak ada enumerasi akun lewat perbedaan status code pada alur lupa-password.
7. Sesi login idle 24 jam, bukan 30 hari.
8. Semua perbaikan tertutup tes; JaCoCo gate tetap hijau.

## 4. Non-goals & anti-goals

Temuan berikut **tidak** dikerjakan di batch ini; dicatat di `.agent/known-issues.md` sebagai
follow-up agar tidak hilang:

- DoS/resource: rentang tanggal `GET /summary` tanpa batas, import backup tanpa batas jumlah
  baris, batas 10 MB import yang dicek setelah body masuk heap, timeout OCR yang tidak
  terjangkau, gambar struk di-decode sebelum batas piksel.
- `DELETE FROM transactions WHERE closing_id = :id` tanpa `user_id` (aman karena aturan aplikasi).
- Peta rate-limiter tak terbatas & state per-instance (catatan skalabilitas D30).
- Swagger/`/v3/api-docs` publik saat profile `prod` tidak aktif.
- `uvi` passkey belum disimpan; import kategori masih 500; cursor rusak masih 500.

**Anti-goal:** mengubah kontrak OpenAPI, menambah endpoint, atau mengubah UI web. Tidak ada
perubahan DTO maupun signature endpoint → tidak ada drift Orval. Status 503 pada alur
lupa-password **tidak** didokumentasikan di OpenAPI (dengan sengaja — agar `docs/openapi.json`
tetap identik).

## 5. Constraints

| Batasan | Sumber |
|---|---|
| JaCoCo gate LINE ≥ 0,996 & BRANCH ≥ 0,979 — tiap baris/branch baru wajib ada tesnya | `api/pom.xml:38-39` |
| `mvn verify` memformat sumber (Spotless apply) dan meregenerasi `docs/openapi.json`; hasil harus identik dengan yang di-commit | `AGENTS.md` §Commands |
| Komentar, Javadoc, dan pesan error berbahasa Indonesia | `AGENTS.md` §Conventions |
| Operasi git di repo nested harus eksplisit `git -C api` (jangan jalankan git dari dalam `api/`) | `.agent/known-issues.md` |
| `mvn verify` butuh Docker Desktop + `JAVA_HOME=C:\Program Files\Java\jdk-21` | `AGENTS.md` |
| Build image API mengompilasi dari source (`mvn package`), bukan memakai jar yang di-commit | `api/Dockerfile:9,25` |
| CI & SnapDeploy memakai **repo root**, bukan repo nested → privatisasi repo nested aman | `.github/workflows/ci.yml`, `.agent/deployment.md` |
| Tidak boleh menyentuh `infra/.env`, `infra/backups/*` | `AGENTS.md` |

## 6. Approaches

### D1 — Repo publik & kredensial bocor

- **A — Privatkan + bersihkan index (DIPILIH).** `api/.gitignore` baru (`.env`, `target/`, `*.log`),
  `git -C api rm -r --cached .env target`, commit, `gh repo edit --visibility private`, push.
  Sejarah lama tetap memuat `.env` → **rotasi password DB di Neon wajib dilakukan owner**.
- **B — Privatkan + rewrite history (`git filter-repo`).** Membersihkan `.env` dari seluruh
  riwayat, tapi mengubah chain commit `[MAIN]` yang dipakai flow deploy.
- **C — Tetap publik.** Ditolak: source code API & kredensial historis tetap bocor.

### D2 — Rotasi session ID saat login

- **A — `httpRequest.changeSessionId()` eksplisit (DIPILIH).** Satu baris di `AuthService.login`
  sebelum `saveContext`, mengikuti pola yang sudah dipakai `PasskeyService.java:272-274`.
  Terbukti bekerja dengan Spring Session JDBC (tes existing `PasskeyFlowTest`).
- **B — Andalkan `sessionFixation(changeSessionId())` milik Spring.** Gagal: `AuthenticationFilter`
  tidak ada di chain (formLogin/httpBasic dimatikan), autentikasi dipanggil manual di controller.
- **C — Buat session baru penuh (`invalidate()` + `getSession(true)`).** Membuang state session lain.

### D3 — Session ID di log

- **A — Ganti dengan sidik jari SHA-256 8 hex (DIPILIH).** Tidak bisa dipakai sebagai kredensial,
  tapi tetap korelasi antar log.
- **B — Hapus total.** Sulit menelusuri insiden lintas-request.
- **C — Log penuh.** Status quo, ditolak.

### D4 — Rate-limit & sumber IP (revisi setelah builder check)

Rantai produksi membuat `X-Forwarded-For` **tidak tepercaya**: Pages Function menyalin header
klien apa adanya, dan container API bisa diakses langsung. Karena itu:

- **A — Rate limiter lepas dari IP (DIPILIH, sesuai pilihan owner).**
  - Bucket **per-email** tetap (5 / 15 menit per aksi) — tidak bisa dipalsukan.
  - Bucket **global** baru (semua percobaan auth, termasuk passkey yang belum tahu email):
    `RATE_LIMIT_GLOBAL_PER_MINUTE`, default 60/menit.
  - Bucket **per-IP dihapus** (status quo sudah bisa dilewati, jadi tidak ada proteksi yang hilang).
  - Client IP tetap direkam untuk **audit/log saja** (telemetry), tidak pernah jadi kunci keamanan.
  - Edge menulis IP yang benar: Pages Function menimpa `X-Forwarded-For` dengan `CF-Connecting-IP`;
    nginx menimpa dengan `$remote_addr`.
  - `server.forward-headers-strategy: none` → `getRemoteAddr()` = peer TCP asli (menghilangkan
    risiko host-header injection dari `X-Forwarded-Host`).
- **B — Edge token (shared secret).** API hanya percaya XFF bila `X-Edge-Token` cocok. memulihkan
  bucket per-IP akurat, tapi butuh secret di 3 tempat + rotasi. Ditolak owner.
- **C — Heuristik peer privat.** Gagal bila peer produksi ternyata IP publik → semua pengguna jadi
  satu bucket global (self-DoS).

**Konsekuensi yang diterima:** penyerang bisa membakar budget global → pengguna lain kena 429
singkat. Diterima karena batas per-akun tetap ketat (5/15 menit) dan aplikasi ber-user kecil.

### D5 — Ganti password & session lain

- **A — SQL mentah dengan pengecualian session aktif (DIPILIH).** Ekstrak helper `SessionInvalidator`
  (1 tempat) dengan dua operasi: `invalidateAll(principal)` dan
  `invalidateOthers(principal, keepSessionId)` → `delete from SPRING_SESSION where PRINCIPAL_NAME = :p
  and SESSION_ID <> :keep`. Satu mekanisme untuk reset-password **dan** ganti-password.
- **B — `FindByIndexNameSessionRepository.findByPrincipalName()`.** API-nya ada tapi generiknya
  merepotkan (return `Map`, harus `deleteById`) → tidak sebanding dengan SQL yang sudah ada.
- **C — Hapus semua session termasuk yang aktif.** User langsung ter-logout setelah mengganti
  password — UX buruk tanpa manfaat tambahan.

### D6 — Passkey

- **A — UV wajib + origin persis (DIPILIH, sesuai pilihan owner).** `userVerification(REQUIRED)`
  untuk assertion dan registrasi; `allowOriginSubdomain(false)`; origin produksi
  `https://personal-expense-4zg.pages.dev` dicocokkan persis. **Preview kehilangan passkey**
  (hanya password) — disetujui owner, tidak ada daftar origin manual per deploy.
- **B — UV wajib saat login saja.** Registrasi tetap `PREFERRED`; passkey lama perlu daftar ulang.
- **C — Biarkan `PREFERRED` + subdomain.** Ditolak.

### D7 — Enumerasi akun pada alur lupa-password

- **A — Status seragam per kondisi fitur (DIPILIH).** Tambah `EmailSender.isAvailable()`:
  email mati → **semua** permintaan dibalas 503 dengan pesan sama (dicek **sebelum** lookup user
  dan **sebelum** rate-limit, supaya budget limiter tidak terpakai saat fitur mati); email aktif →
  semua dibalas 204 (terdaftar maupun tidak).
- **B — Swallow error pengiriman → selalu 204.** User tidak pernah tahu email mati.
- **C — Biarkan.** Ditolak: 503 vs 204 = oracle keberadaan akun.

Bonus kecil di area yang sama: aksi limiter `reset` dipecah jadi `reset-request` dan
`reset-consume` → meminta kode 5× tidak lagi membuat pengguna terkunci saat menyubmit kode.

### D8 — Masa berlaku session

- **A — Idle 24 jam (DIPILIH).** `spring.session.timeout: 24h` (kunci `server.servlet.*` inert
  di bawah Spring Session, tetap ikut diubah agar konsisten).
- **B — 30 menit + re-auth untuk aksi sensitif.** Butuh UI tambahan.
- **C — Tetap 30 hari.** Ditolak.

### D9 — Passkey ceremony

- **A — Burn challenge + TTL 5 menit + rate-limit endpoint options (DIPILIH).** Attribute
  challenge yang ada tetap `String` (kompatibilitas sesi lama); TTL disimpan sebagai attribute
  `Long` terpisah; attribute dihapus **sebelum** verifikasi (sekali pakai untuk hasil apa pun);
  challenge yang lebih tua dari 5 menit ditolak; `POST /api/v1/passkey/login/options` ikut
  bucket global.
- **B — Biarkan.** Challenge bertahan 30 hari; endpoint options tanpa rate-limit → session DB
  tumbuh tanpa batas.

## 7. Detail implementasi

### D1 — Git & repo

1. `api/.gitignore` (baru): `.env`, `target/`, `*.log`, `!.mvn/`, `!.mvn/wrapper/`.
2. `git -C api rm -r --cached .env target` (file di disk tetap ada).
3. Commit di repo nested: `chore(api): keluarkan .env dan target/ dari index`.
4. `gh repo edit mr-awe-dev/personal-expense-api --visibility private`.
5. `git -C api push origin main`.
6. Verifikasi: `git -C api ls-tree -r origin/main --name-only` tanpa `.env`/`.jar`;
   `gh repo view ... --json visibility` → PRIVATE.

### D2/D3 — `AuthService.login`

```java
httpRequest.getSession(true);
httpRequest.changeSessionId();                 // rotasi ID sebelum simpan context
securityContextRepository.saveContext(context, httpRequest, httpResponse);
...
log.info(LOGIN_SUCCESS_MARKER, "Login successful: userId={}, email={}, ip={}, sessionFingerprint={}",
        user.getId(), AuditLog.maskEmail(email), ipAddress, AuditLog.fingerprint(sessionId));
```

`AuditLog.fingerprint(id)` = 8 hex char pertama SHA-256. Baris `sessionId=` mentah dihapus dari
`AuthService` **dan** `PasskeyService`.

### D4 — Limiter & IP

- `LoginRateLimiter`:
  - hapus `ipBuckets` + parameter `clientIp` dari `assertAttemptAllowed`;
  - tambah `globalBucket` (kapasitas `app.rate-limit.global-requests-per-minute`, default 60);
  - `assertAttemptAllowed(@Nullable String email, String action)`: konsumsi bucket global selalu,
    bucket per-email bila `email != null`;
  - `recordFailure` / `recordSuccess` tetap per-email (delay progresif tidak berubah).
- `AuthService.login`: `rateLimiter.assertAttemptAllowed(email)`; `PasskeyService.login`:
  `rateLimiter.assertAttemptAllowed(null, "passkey-login")` → hanya bucket global.
- `PasskeyService.resolveClientIp` (salinan privat) **dihapus**; pakai `AuditLog.clientIp()` untuk log.
- `AuthService.login` & `PasskeyService` pakai `AuditLog.clientIp()` untuk log; tidak ada lagi
  pemanggilan `getRemoteAddr()` untuk keperluan keamanan.
- `application.yml`: `server.forward-headers-strategy: none`;
  `app.rate-limit.ip-requests-per-minute` **dihapus**, `global-requests-per-minute: ${RATE_LIMIT_GLOBAL_PER_MINUTE:60}`
  (default aman & non-secret → tidak memutus deployment yang ada).
- `functions/api/[[path]].ts`: `headers.set('X-Forwarded-For', cfConnectingIp)` — IP asli dari
  Cloudflare (bukan milik penyerang).
- `infra/docker/web.nginx.conf.template`: `proxy_set_header X-Forwarded-For $remote_addr;` (menimpa).
- **Verifikasi kontrak:** `mvn verify` harus menghasilkan `docs/openapi.json` yang identik. Bila
  springdoc ikut bergeser karena `forward-headers-strategy`, **kembalikan** ke `framework` dan
  catat alasannya (IP sudah bukan kunci keamanan, jadi tidak ada risiko keamanan tambahan).

### D5 — `SessionInvalidator` + ganti password

- Komponen baru `auth/SessionInvalidator` (pakai `JdbcClient`), metode:
  `invalidateAll(String principal)` dan `invalidateOthers(String principal, String keepSessionId)`.
- `PasswordResetService.invalidateSessions` → memakai `SessionInvalidator.invalidateAll`.
- `UserService.changePassword(user, currentPassword, newPassword, currentSessionId)` → setelah
  mengganti hash: `sessionInvalidator.invalidateOthers(user.getEmail(), currentSessionId)`.
- `AuthController.change-password` meneruskan `httpRequest.getSession(false).getId()`.

### D6 — Passkey

- `PasskeyService.createLoginOptions`: `StartAssertionOptions.builder().userVerification(REQUIRED)`.
- `PasskeyService.createRegistrationOptions`: `authenticatorSelection(... .userVerification(REQUIRED))`.
- `WebAuthnServer`: `.allowOriginSubdomain(false)`.
- Konsekuensi: passkey di preview branch tidak bisa dipakai (hanya password) — disetujui owner.

### D7 — `EmailSender.isAvailable()`

- `EmailSender` menambah `boolean isAvailable()`; `NoopEmailSender` → `false`;
  `BrevoEmailSender` → `true`.
- `PasswordResetService.request()` urutan: cek `isAvailable()` → bila false, lempar
  `ApiException.serviceUnavailable("Fitur email belum diaktifkan pada lingkungan ini")`
  untuk **semua** email; bila true → rate-limit → lookup user → 204 untuk email terdaftar maupun
  tidak terdaftar.
- `NoopEmailSender.send()` tetap melempar 503 (fail-closed) + perlu **unit test khusus** agar
  coverage-nya tidak hilang (gate JaCoCo).

### D8 — `application.yml`

`spring.session.timeout: 30d → 24h`; `server.servlet.session.timeout: 30d → 24h`.

### D9 — `PasskeyService`

- Simpan `Long` epoch-millis challenge di attribute terpisah (`*_ISSUED_AT`).
- Baca attribute challenge **lalu hapus** sebelum verifikasi; tolak bila umur > 5 menit.
- `POST /api/v1/passkey/login/options` memanggil limiter global.

## 8. Tes yang akan ditulis / diperbarui

| Area | Tes | Status |
|---|---|---|
| D2 | `AuthFlowTest`: ID session berubah setelah login; ID lama tidak lagi terautentikasi | baru |
| D3 | `AuthFlowTest`/`PasskeyFlowTest`: log event tidak memuat ID session mentah, memuat fingerprint | baru |
| D4 | `LoginRateLimiterUnitTest`: bucket global habis setelah N percobaan; bucket per-email terpisah; `null` email hanya kena global | baru |
| D4 | `AuthUnitTest`: pemanggilan limiter tanpa argumen IP | **diperbarui** |
| D4 | `PasskeyServiceTest`: `resolveClientIp` dihapus → `AuditLog.clientIp` dipakai | **diperbarui** |
| D5 | `AuthFlowTest`: dua session, ganti password di satu → session lain 401, session sendiri tetap 200 | baru |
| D6 | `PasskeyFlowTest`: opsi assertion/registrasi menyertakan UV=REQUIRED | baru |
| D6 | `WebAuthnServerTest`: origin subdomain ditolak | baru |
| D7 | `ForgotPasswordFlowTest`: `isAvailable()` di-stub `true` | **diperbarui** |
| D7 | `ForgotPasswordFlowTest`: email mati → 503 untuk email terdaftar **dan** tidak terdaftar | baru |
| D7 | `NoopEmailSenderTest` (baru): `send()` melempar 503 & `isAvailable()` false | baru |
| D8 | `ConfigJdbcAndCsrfUnitTest`: `spring.session.timeout` = 24h | **diperbarui** |
| D9 | `PasskeyFlowTest`: challenge lama ditolak; challenge habis dipakai setelah percobaan gagal | baru |

## 9. Validasi

1. `cd api && mvn -B -ntp verify` — Spotless, seluruh suite + tes baru, JaCoCo gate, regenerasi
   `docs/openapi.json`.
2. `git diff --stat docs/openapi.json` harus kosong (tanpa drift kontrak).
3. `gh repo view mr-awe-dev/personal-expense-api --json visibility` → PRIVATE.
4. `git -C api ls-tree -r origin/main --name-only` → tidak ada `.env`/`.jar`.
5. Tidak ada perubahan di `web/` (kecuali `functions/api/[[path]].ts` yang bukan bagian build
   Vite) → alur web typecheck → lint → test → build:check tidak dijalankan pada batch ini;
   dicatat sebagai "tidak ada perubahan web".

## 10. Yang tidak bisa dikerjakan agent (checklist owner)

1. **Rotasi password DB di Neon** (panel) lalu perbarui `api/.env` → wajib; tanpa ini, kredensial
   yang sudah bocor masih berlaku meski repo privat.
2. Deploy ulang image API (`docker compose build api && docker compose up -d api` untuk stack lokal).
3. Kalau `RATE_LIMIT_GLOBAL_PER_MINUTE` perlu disesuaikan, opsional (default 60 sudah aman).
4. Origin passkey: pastikan `WEBAUTHN_ALLOWED_ORIGINS` berisi **hanya** origin produksi
   (tanpa subdomain wildcard) — feature flag passkey (`WEBAUTHN_ENABLED`) tetap opt-in.
