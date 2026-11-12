# API Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menutup kebocoran kredensial DB ke repo GitHub publik dan menutup 8 temuan keamanan pada jalur autentikasi (session fixation, session id di log, rate-limit yang bisa dipalsukan, session yang tidak di-kill saat ganti password, enumerasi akun lewat OTP, passkey tanpa biometrik, challenge passkey tanpa TTL, sesi 30 hari).

**Architecture:** Semua perubahan ada di API Spring Boot (`api/`) kecuali dua file edge (`functions/api/[[path]].ts` untuk Pages Function, `infra/docker/web.nginx.conf.template` untuk nginx) dan operasi git pada repo nested `api/` (deploy-mirror yang bocor). Rate limiter direvisi agar tidak lagi memakai IP sebagai kunci keamanan (IP tidak tepercaya di topologi Pages), digantikan bucket per-email yang sudah ada + bucket global baru. Sesi divalidasi ulang lewat `SPRING_SESSION` seperti alur reset-password yang sudah ada.

**Tech Stack:** Java 21, Spring Boot 3.5.16, Spring Security 6.5, Spring Session JDBC (tabel `SPRING_SESSION`), Bucket4j, Yubico `webauthn-server-core` 2.10.1, PostgreSQL 17 + Testcontainers, JUnit 5 + Mockito, Maven 3.9 (`api/`), TypeScript (fungsi Pages).

**Spec:** `docs/superpowers/specs/2026-11-12-api-security-hardening-design.md`

## Global Constraints

- **JaCoCo gate:** LINE ≥ 0,996 dan BRANCH ≥ 0,979 (`api/pom.xml:38-39`) — rasio ini = hasil aktual suite, jadi kode baru **wajib** punya test atau build gagal.
- **`mvn verify` tidak read-only:** Spotless apply memformat sumber Java; commit setelah verify.
- **Perintah API:** `cd api && mvn -B -ntp verify` (suite penuh + gate + regenerasi `docs/openapi.json`); tes tunggal: `cd api && mvn -B -ntp -Dtest=ClassName#method test`.
- **JAVA_HOME:** `C:\Program Files\Java\jdk-21` + Maven 3.9.16 di PATH; Docker Desktop harus jalan (Testcontainers).
- **Tidak boleh ada drift kontrak:** `docs/openapi.json` hasil `mvn verify` harus identik dengan yang di-commit. Jangan menambah `@ApiResponse`/mengubah signature endpoint.
- **Bahasa:** komentar, Javadoc, pesan error, dan nama tes berbahasa Indonesia; identifier bahasa Inggris.
- **Web:** `pnpm` tidak bisa dipakai di mesin ini → pakai `npm --prefix web run typecheck` dan `npm --prefix web run lint`.
- **Git di repo nested:** selalu `git -C api …` (dari root), jangan `cd api` lalu git.
- **Tidak boleh menyentuh** `infra/.env`, `infra/backups/*`, dan tidak menyalin nilai rahasia ke dokumen mana pun.

## Review Focus

1. **Percobaan login dari IP berbeda untuk email yang sama** — email yang sama harus tetap kena bucket per-email (IP tak lagi relevan sebagai kunci). → Task 3.
2. **Email terdaftar vs tidak terdaftar saat fitur email mati** — jawaban HTTP harus identik (503 untuk keduanya), dan tidak ada kode OTP yang terbit. → Task 5.
3. **Sesi anonim yang sudah punya challenge passkey dari versi lama (tanpa atribut TTL)** — passkey login tidak boleh 500 (ClassCastException), dan challenge lama (>5 menit) harus ditolak. → Task 6.
4. **Ganti password dari perangkat lain** — session perangkat lain harus mati, session perangkat yang mengganti password harus tetap hidup. → Task 4.
5. **Environment yang masih mengirim `RATE_LIMIT_IP_PER_MINUTE` dan tidak mengirim `RATE_LIMIT_GLOBAL_PER_MINUTE`** — API harus tetap start (nilai default aman), tidak boleh fail-fast. → Task 7.

---

### Task 1: Privatisasi repo nested & keluarkan `.env`/`target/` dari index

**Files:**
- Create: `api/.gitignore`
- Modify (index repo nested, bukan working tree): `api/.env`, `api/target/**`

**Interfaces:**
- Consumes: tidak ada.
- Produces: repo `github.com/mr-awe-dev/personal-expense-api` berstatus private; `.env` dan `target/` tidak lagi ter-track di `origin/main`.

- [ ] **Step 1: Buat `api/.gitignore`**

Buat file `api/.gitignore` berisi:

```gitignore
.env
target/
*.log
!.mvn/
!.mvn/wrapper/
```

- [ ] **Step 2: Pastikan `.env` & `target/` keluar dari index repo nested**

Jalankan dari root repo:

```bash
git -C api rm -r --cached .env target
```

File di disk **tetap ada** (`--cached` hanya menyentuh index). Verifikasi: `git -C api status --short` menampilkan `D  .env` dan `D  target/...`.

- [ ] **Step 3: Commit di repo nested**

```bash
git -C api commit -m "chore(api): keluarkan .env dan target/ dari index"
```

- [ ] **Step 4: Ubah visibilitas repo jadi private**

```bash
gh repo edit mr-awe-dev/personal-expense-api --visibility private --accept-visibility-change-consequences
```

Flag `--accept-visibility-change-consequences` WAJIB pada gh versi di mesin ini (tanpa flag, gh
menolak dengan pesan eksplisit). Perintah ini memerlukan hak **admin** pada repo: token yang
terautentikasi di mesin ini (`yand06`) hanya punya `push` → gh membalas HTTP 404. Bila itu
terjadi, **owner** yang harus privatisasi manual (Settings → Danger Zone → Change visibility →
Private) — jangan memaksa lewat token lain.

- [ ] **Step 5: Push ke remote nested**

```bash
git -C api push origin main
```

- [ ] **Step 6: Verifikasi**

```bash
gh repo view mr-awe-dev/personal-expense-api --json visibility
git -C api ls-tree -r origin/main --name-only | Select-String -Pattern "\.env$|\.jar$"
```

Harapan: `"visibility":"PRIVATE"` dan **tidak ada** baris yang cocok (keluaran kosong). `api/.env` di disk tidak boleh ikut terhapus.

- [ ] **Step 7: Catat di memory (nilai rahasia TIDAK ikut dicatat)**

Di `.agent/known-issues.md`, tambahkan paragraf pada bagian "Nested git repository under `api/`": repo nested sudah di-private-kan pada 2026-11-12, `.env` + `target/` dikeluarkan dari index via `git rm --cached`; **rotasi password DB di Neon masih wajib dilakukan owner** karena nilai lama tetap ada di riwayat commit.

---

### Task 2: Rotasi session ID saat login & jangan pernah log session ID mentah

**Files:**
- Modify: `api/src/main/java/com/fastwork/expense/common/AuditLog.java` (tambah `fingerprint`)
- Modify: `api/src/main/java/com/fastwork/expense/auth/AuthService.java:94-117`
- Modify: `api/src/main/java/com/fastwork/expense/passkey/PasskeyService.java:279-285`
- Test: `api/src/test/java/com/fastwork/expense/auth/AuthUnitTest.java`, `api/src/test/java/com/fastwork/expense/passkey/PasskeyServiceTest.java`

**Interfaces:**
- Consumes: tidak ada.
- Produces: `public static String AuditLog.fingerprint(String value)` → 8 hex char pertama SHA-256, `""` bila input null/kosong.

- [ ] **Step 1: Tulis test gagal — `AuditLogTest`**

Tambahkan ke `api/src/test/java/com/fastwork/expense/common/AuditLogTest.java`:

```java
@Test
void fingerprintMenghasilkanDelapanHexDanTidakMengandungNilaiAwal() {
    String id = "session-id-rahasia";
    String fingerprint = AuditLog.fingerprint(id);
    assertThat(fingerprint).hasSize(8).matches("[0-9a-f]{8}");
    assertThat(fingerprint).doesNotContain(id);
    assertThat(AuditLog.fingerprint(id)).isEqualTo(fingerprint);
    assertThat(AuditLog.fingerprint(null)).isEmpty();
    assertThat(AuditLog.fingerprint("")).isEmpty();
}
```

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=AuditLogTest test`
Expected: FAIL — `cannot find symbol: method fingerprint(String)`.

- [ ] **Step 3: Implementasikan `AuditLog.fingerprint`**

Tambahkan ke `AuditLog` (import `java.nio.charset.StandardCharsets`, `java.security.MessageDigest`, `java.security.NoSuchAlgorithmException`, `java.util.HexFormat`):

```java
/**
 * Sidik jari satu-arah untuk korelasi log tanpa Manufacturer bocor kredensial: 8 hex char pertama
 * dari SHA-256 nilai asal. Nilai balik tidak dapat dibalik ke session id.
 */
public static String fingerprint(String value) {
    if (value == null || value.isEmpty()) {
        return "";
    }
    try {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
        return HexFormat.of().formatHex(hash).substring(0, 8);
    } catch (NoSuchAlgorithmException ex) {
        throw new IllegalStateException(ex);
    }
}
```

- [ ] **Step 4: Tulis test gagal — rotasi session ID pada login**

Di `api/src/test/java/com/fastwork/expense/auth/AuthUnitTest.java`, tambahkan test (pola setup
disalin dari test `loginSuccessWithForwardedIpAndExistingSession` di file yang sama):

```java
@Test
void loginMemutarIdSesiSebelumMenyimpanContext() {
    UUID userId = UUID.randomUUID();

    PetPrincipal principal = mock(PetPrincipal.class);
    when(principal.getId()).thenReturn(userId);

    Authentication authentication = mock(Authentication.class);
    when(authentication.getPrincipal()).thenReturn(principal);

    User user = mock(User.class);
    when(user.getId()).thenReturn(userId);

    when(authenticationManager.authenticate(any(Authentication.class)))
            .thenReturn(authentication);
    when(userDetailsService.userById(userId)).thenReturn(user);

    MockHttpServletRequest request = new MockHttpServletRequest();
    request.getSession(true);
    String idSebelum = request.getSession(false).getId();

    MockHttpServletResponse response = new MockHttpServletResponse();

    service.login(new LoginRequest("admin@example.com", "password"), request, response);

    assertThat(request.getSession(false).getId()).isNotEqualTo(idSebelum);
}
```

- [ ] **Step 5: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=AuthUnitTest test`
Expected: FAIL — ID sesi tidak berubah.

- [ ] **Step 6: Implementasikan rotasi ID sesi di `AuthService.login`**

Di `AuthService.java`, ganti blok:

```java
        httpRequest.getSession(true);
        securityContextRepository.saveContext(context, httpRequest, httpResponse);
```

menjadi:

```java
        httpRequest.getSession(true);
        httpRequest.changeSessionId();
        securityContextRepository.saveContext(context, httpRequest, httpResponse);
```

`getSession(true)` harus mendahului `changeSessionId()` (Spring Session melempar `IllegalStateException` bila session belum ada).

- [ ] **Step 7: Ganti log session ID mentah di `AuthService`**

Di `AuthService.java:111-117`, ganti baris log:

```java
        log.info(
                LOGIN_SUCCESS_MARKER,
                "Login successful: userId={}, email={}, ip={}, sessionFingerprint={}",
                user.getId(),
                AuditLog.maskEmail(email),
                ipAddress,
                AuditLog.fingerprint(sessionId));
```

- [ ] **Step 8: Ganti log session ID mentah di `PasskeyService`**

Di `PasskeyService.java:279-285`, ganti nilai `sessionId={}` menjadi `sessionFingerprint={}` dengan nilai `AuditLog.fingerprint(request.getSession(false).getId())`.

- [ ] **Step 9: Tulis test — session ID mentah tidak boleh muncul di log**

Di `AuthUnitTest.java`, perbarui test `loginSuccessWithFreshRequestLogsPlaceholderSessionId` (baris ~274) menjadi dua assert:

```java
assertThat(request.getSession(false).getId()).isNotBlank();
assertThat(logAppender.list).noneMatch(e -> e.getFormattedMessage().contains(request.getSession(false).getId()));
assertThat(logAppender.list).anyMatch(e -> e.getFormattedMessage().contains("sessionFingerprint="));
```

Pastikan `logAppender` sudah terpasang pada logger `AuthService` di test tersebut; bila belum, tambahkan pola attach/detach seperti di `ForgotPasswordFlowTest.java:75-91`.

- [ ] **Step 10: Jalankan test terkait**

Run: `cd api && mvn -B -ntp -Dtest=AuditLogTest+AuthUnitTest+PasskeyServiceTest test`
Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add api/src/main/java/com/fastwork/expense/common/AuditLog.java api/src/main/java/com/fastwork/expense/auth/AuthService.java api/src/main/java/com/fastwork/expense/passkey/PasskeyService.java api/src/test/java/com/fastwork/expense/common/AuditLogTest.java api/src/test/java/com/fastwork/expense/auth/AuthUnitTest.java api/src/test/java/com/fastwork/expense/passkey/PasskeyServiceTest.java
git commit -m "fix(api): rotasi id sesi saat login dan jangan log id sesi mentah"
```

---

### Task 3: Rate limiter lepas dari IP + bucket global + edge menimpa IP

**Files:**
- Modify: `api/src/main/java/com/fastwork/expense/auth/LoginRateLimiter.java`
- Modify: `api/src/main/java/com/fastwork/expense/auth/AuthService.java:64`
- Modify: `api/src/main/java/com/fastwork/expense/auth/PasswordResetService.java:75,143`
- Modify: `api/src/main/java/com/fastwork/expense/passkey/PasskeyService.java:206-212,364-378`
- Modify: `api/src/main/resources/application.yml:49,107-112`
- Modify: `api/src/main/resources/application-test.yml:27-32`
- Modify: `functions/api/[[path]].ts:17-18`
- Modify: `infra/docker/web.nginx.conf.template:21,31`
- Test: `api/src/test/java/com/fastwork/expense/auth/LoginRateLimiterUnitTest.java`, `api/src/test/java/com/fastwork/expense/auth/AuthUnitTest.java`, `api/src/test/java/com/fastwork/expense/passkey/PasskeyServiceTest.java`

**Interfaces:**
- Consumes: `AuditLog.clientIp(HttpServletRequest)` (dari Task 2, tidak berubah).
- Produces:
  - `public void LoginRateLimiter.assertAttemptAllowed(String email)` — aksi default `"login"`.
  - `public void LoginRateLimiter.assertAttemptAllowedFor(@Nullable String email, String action)` — nama **baru** (bukan `assertAttemptAllowed(email, action)`) supaya pemanggilan lama `assertAttemptAllowed(ip, email)` gagal compile, bukan diam-diam tertukar makna.
  - `public void LoginRateLimiter.setGlobalRequestsPerMinute(int)` (pengganti `setIpRequestsPerMinute`).

- [ ] **Step 1: Tulis test gagal — bucket global**

Rewrite `api/src/test/java/com/fastwork/expense/auth/LoginRateLimiterUnitTest.java` agar memakai API baru:

```java
@Test
void bucketGlobalBerbatasUntukSemuaPercobaan() {
    limiter.setEnabled(true);
    limiter.setGlobalRequestsPerMinute(2);
    assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "login")).doesNotThrowAnyException();
    assertThatCode(() -> limiter.assertAttemptAllowedFor("d@e.f", "login")).doesNotThrowAnyException();
    assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("g@h.i", "login"))
            .isInstanceOf(ApiException.class);
}
```

Tambahkan test lain (nilai eksplisit, agar tidak bergantung pada test lain):

```java
@Test
void bucketPerEmailTerpisahDariBucketGlobal() {
    limiter.setEnabled(true);
    limiter.setGlobalRequestsPerMinute(10);
    limiter.setEmailRequestsPerWindow(1);
    assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "login")).doesNotThrowAnyException();
    assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("a@b.c", "login"))
            .isInstanceOf(ApiException.class);
    // Email lain masih boleh: bucket global belum habis.
    assertThatCode(() -> limiter.assertAttemptAllowedFor("d@e.f", "login")).doesNotThrowAnyException();
}

@Test
void emailKosongHanyaKenaBucketGlobal() {
    limiter.setEnabled(true);
    limiter.setGlobalRequestsPerMinute(1);
    assertThatCode(() -> limiter.assertAttemptAllowedFor(null, "passkey-login")).doesNotThrowAnyException();
    assertThatThrownBy(() -> limiter.assertAttemptAllowedFor(null, "passkey-login"))
            .isInstanceOf(ApiException.class);
}
```

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=LoginRateLimiterUnitTest test`
Expected: FAIL — `assertAttemptAllowedFor` belum ada.

- [ ] **Step 3: Implementasikan limiter baru**

Di `LoginRateLimiter.java`:

1. Hapus field `ipBuckets` dan `ipRequestsPerMinute`; hapus setter `setIpRequestsPerMinute`.
2. Tambah field `private int globalRequestsPerMinute = 60;` dan
   `private Bucket globalBucket = fixedWindowBucket(60, Duration.ofMinutes(1));`
   (bucket global **tidak** per-key → cukup satu instance; `globalBucket` sengaja **non-final**
   karena dibangun ulang saat `setGlobalRequestsPerMinute` dipanggil).
3. Ganti `assertAttemptAllowed(String clientIp, String email)` dan `assertAttemptAllowed(String clientIp, String email, String action)` dengan:

```java
    public void assertAttemptAllowed(String email) {
        assertAttemptAllowedFor(email, "login");
    }

    public void assertAttemptAllowedFor(String email, String action) {
        if (!enabled) {
            return;
        }
        if (!globalBucket.tryConsume(1)) {
            log.warn("Rate limit global (per menit)");
            throw ApiException.rateLimited(
                    60, "Terlalu banyak percobaan masuk. Coba lagi nanti.");
        }
        if (email == null || email.isBlank()) {
            return;
        }
        // ... sisa logika bucket per-email yang sudah ada (tanpa bagian IP) ...
    }
```

4. Tambah setter `setGlobalRequestsPerMinute(int)`; pada setter, buat ulang `globalBucket` (ubah field menjadi non-final).

- [ ] **Step 4: Jalankan test, harus hijau**

Run: `cd api && mvn -B -ntp -Dtest=LoginRateLimiterUnitTest test`
Expected: PASS.

- [ ] **Step 5: Update semua pemanggil**

- `AuthService.java:64` → `rateLimiter.assertAttemptAllowed(email);`
- `PasswordResetService.java:75` → `rateLimiter.assertAttemptAllowedFor(normalized, "reset-request");`
- `PasswordResetService.java:143` → `rateLimiter.assertAttemptAllowedFor(email, "reset-consume");`
- `PasswordResetService.java:155` dan `:171` → `recordFailure(email, "reset-consume")` / `recordSuccess(email, "reset-consume")`
- `PasskeyService.java:212` → `rateLimiter.assertAttemptAllowedFor(null, "passkey-login");`
- Hapus method privat `resolveClientIp` di `PasskeyService.java:364-378`; untuk log IP pakai `AuditLog.clientIp(request)` (import yang sudah ada di file itu).

- [ ] **Step 6: Update konfigurasi**

- `application.yml`: hapus `ip-requests-per-minute: ${RATE_LIMIT_IP_PER_MINUTE}`; tambahkan `global-requests-per-minute: ${RATE_LIMIT_GLOBAL_PER_MINUTE:60}`.
- `application.yml`: tambahkan `forward-headers-strategy: none` pada blok `server:` (setelah `port:`).
- `application-test.yml`: ganti `ip-requests-per-minute: 20` menjadi `global-requests-per-minute: 60`.

- [ ] **Step 7: Update edge agar IP yang diteruskan trustworthy**

- `functions/api/[[path]].ts`: setelah `headers.delete('host')`, tambahkan:

```ts
  const clientIp = request.headers.get('CF-Connecting-IP')
  headers.set('X-Forwarded-For', clientIp ?? 'unknown')
```

  Header dari penyerang (`X-Forwarded-For` milik browser) ditimpa, bukan diteruskan.
- `infra/docker/web.nginx.conf.template`: di blok `/api/` dan `/actuator/`, ganti `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` menjadi `proxy_set_header X-Forwarded-For $remote_addr;`.

- [ ] **Step 8: Update test yang memanggil API lama**

- `AuthUnitTest.java`: baris ~83 `verify(rateLimiter).assertAttemptAllowed(any(), eq(""))` → `verify(rateLimiter).assertAttemptAllowed(eq(""))`; baris ~122 dan ~141 `verify(rateLimiter).assertAttemptAllowed(request.getRemoteAddr(), "a@b.c")` → `verify(rateLimiter).assertAttemptAllowed("a@b.c")`; baris ~435 `verify(rateLimiter).assertAttemptAllowed("192.168.1.10", "a@b.c")` → `verify(rateLimiter).assertAttemptAllowed("a@b.c")`.
- `AuthUnitTest.java`, test `forwardedForUsesFirstClientIp` (baris ~106): ubah nama menjadi `ipForwardedHanyaDipakaiUntukLog` dan assert limiter **tidak** diberi argumen IP: `verify(rateLimiter).assertAttemptAllowed("a@b.c");` (tanpa parameter IP) — assertion IP tidak lagi berlaku untuk limiter.
- `PasskeyServiceTest.java`: baris ~210-233, test `loginResolvesClientIpFromForwardedHeaders` → tulis ulang menjadi dua test:
  - `limiterPasskeyTidakDiberiIp`: `verify(rateLimiter).assertAttemptAllowedFor(null, "passkey-login");`
  - `ipForwardedHanyaDipakaiUntukLog`: set header `X-Forwarded-For: 1.2.3.4` lalu assert log memuat `ip=1.2.3.4`.

- [ ] **Step 9: Jalankan test terkait**

Run: `cd api && mvn -B -ntp -Dtest=LoginRateLimiterUnitTest+AuthUnitTest+PasskeyServiceTest+AuthFlowTest+AuthRateLimitTest+ForgotPasswordFlowTest test`
Expected: PASS.

- [ ] **Step 10: Validasi fungsi Pages tetap typecheck & lint**

Run: `npm --prefix web run typecheck` lalu `npm --prefix web run lint`
Expected: keduanya PASS (file `functions/` ikut ter-cover `web/tsconfig.app.json`).

- [ ] **Step 11: Commit**

```bash
git add api/src/main/java/com/fastwork/expense/auth api/src/main/java/com/fastwork/expense/passkey/PasskeyService.java api/src/main/resources/application.yml api/src/main/resources/application-test.yml api/src/test functions infra/docker/web.nginx.conf.template
git commit -m "fix(api): rate limiter lepas dari ip dan pakai bucket global"
```

---

### Task 4: Ganti password mengakhiri session lain

**Files:**
- Create: `api/src/main/java/com/fastwork/expense/auth/SessionInvalidator.java`
- Modify: `api/src/main/java/com/fastwork/expense/auth/PasswordResetService.java:65,170,181-186`
- Modify: `api/src/main/java/com/fastwork/expense/user/UserService.java:40-47`
- Modify: `api/src/main/java/com/fastwork/expense/auth/AuthController.java:49-55`
- Test: `api/src/test/java/com/fastwork/expense/auth/AuthFlowTest.java`, `api/src/test/java/com/fastwork/expense/user/UserUnitTest.java`

**Interfaces:**
- Consumes: tidak ada.
- Produces:
  - `public int SessionInvalidator.invalidateAll(String principal)` → jumlah baris `SPRING_SESSION` yang dihapus.
  - `public int SessionInvalidator.invalidateOthers(String principal, String keepSessionId)` → idem, kecuali session dengan `SESSION_ID = keepSessionId`.
  - `public void UserService.changePassword(User user, String currentPassword, String newPassword, String currentSessionId)`.

- [ ] **Step 1: Tulis test gagal — session lain mati setelah ganti password**

Di `api/src/test/java/com/fastwork/expense/auth/AuthFlowTest.java`, tambahkan:

```java
@Test
void gantiPasswordMengakhiriSessionLainTapiMenjagaSessionSendiri() throws Exception {
    Cookie perangkatLain = login(EMAIL, PASSWORD, 200);
    Cookie perangkatIni = login(EMAIL, PASSWORD, 200);

    mockMvc.perform(post("/api/v1/auth/change-password").cookie(perangkatIni)
            .with(csrf())
            .content("{\"currentPassword\":\"" + PASSWORD + "\",\"newPassword\":\"PasswordBaru12345\"}"))
            .andExpect(status().isNoContent());

    mockMvc.perform(get("/api/v1/me").cookie(perangkatLain)).andExpect(status().isUnauthorized());
    mockMvc.perform(get("/api/v1/me").cookie(perangkatIni)).andExpect(status().isOk());
}
```

Gunakan helper `login`/`csrf` yang sudah ada di file tersebut.

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=AuthFlowTest test`
Expected: FAIL — session perangkat lain masih valid.

- [ ] **Step 3: Implementasikan `SessionInvalidator`**

Buat `api/src/main/java/com/fastwork/expense/auth/SessionInvalidator.java`:

```java
package com.fastwork.expense.auth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Mengakhiri sesi JDBC milik satu principal. Tabel SPRING_SESSION menyimpan SESSION_ID mentah
 * (CHAR(36)) dan PRINCIPAL_NAME sebagai indeks, jadi penghapusan cukup lewat SQL.
 */
@Component
public class SessionInvalidator {

    private final JdbcClient jdbcClient;

    public SessionInvalidator(JdbcClient jdbcClient) {
        this.jdbcClient = jdbcClient;
    }

    /** Menghapus seluruh sesi milik principal. */
    public int invalidateAll(String principal) {
        return jdbcClient
                .sql("delete from SPRING_SESSION where PRINCIPAL_NAME = :principal")
                .param("principal", principal)
                .update();
    }

    /**
     * Menghapus seluruh sesi milik principal kecuali sesi yang sedang aktif. Sesi aktif dipakai
     * {@code null} atau kosong berarti tidak ada yang dikecualikan.
     */
    public int invalidateOthers(String principal, String keepSessionId) {
        if (keepSessionId == null || keepSessionId.isBlank()) {
            return invalidateAll(principal);
        }
        return jdbcClient
                .sql(
                        "delete from SPRING_SESSION where PRINCIPAL_NAME = :principal"
                                + " and SESSION_ID <> :keep")
                .param("principal", principal)
                .param("keep", keepSessionId)
                .update();
    }
}
```

- [ ] **Step 4: Pakai `SessionInvalidator` di `PasswordResetService`**

- Ganti field `private final JdbcClient jdbcClient;` dengan `private final SessionInvalidator sessionInvalidator;`.
- Ganti pemanggilan `int sessions = invalidateSessions(email);` → `int sessions = sessionInvalidator.invalidateAll(email);`
- Hapus method privat `invalidateSessions`.
- Import `SessionInvalidator` tidak perlu (paket sama).

- [ ] **Step 5: Ganti `UserService.changePassword`**

Ganti signature dan isi:

```java
    @Transactional
    public void changePassword(
            User user, String currentPassword, String newPassword, String currentSessionId) {
        validatePassword(newPassword);
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
            throw ApiException.badRequest("INVALID_CREDENTIALS", "Password lama salah");
        }
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        userRepository.saveAndFlush(user);
        sessionInvalidator.invalidateOthers(user.getEmail(), currentSessionId);
    }
```

Tambahkan field `private final SessionInvalidator sessionInvalidator;` dan import
`com.fastwork.expense.auth.SessionInvalidator`.

- [ ] **Step 6: Kirim session id dari controller**

Di `AuthController.change-password`:

```java
    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Ganti password milik pengguna yang sedang masuk")
    public void changePassword(
            @Valid @RequestBody ChangePasswordRequest request, HttpServletRequest httpRequest) {
        userService.changePassword(
                currentUser.get(),
                request.currentPassword(),
                request.newPassword(),
                httpRequest.getSession(false) == null ? null : httpRequest.getSession(false).getId());
    }
```

- [ ] **Step 7: Jalankan test, harus hijau**

Run: `cd api && mvn -B -ntp -Dtest=AuthFlowTest+UserUnitTest+PasswordResetFlowTest test`
Expected: PASS.

- [ ] **Step 8: Pastikan tidak ada pemanggil `changePassword` lain**

Fakta terverifikasi: `changePassword` hanya dipanggil `AuthController.change-password`
(`api/src/main/java/com/fastwork/expense/auth/AuthController.java:53`); CLI `reset-password` memakai
`UserService.setPassword` (tanpa parameter session) sehingga tidak berubah. Tidak ada perubahan
 tambahan. Jalankan `cd api && mvn -B -ntp -Dtest=UserUnitTest test` → PASS.

- [ ] **Step 9: Commit**

```bash
git add api/src/main/java/com/fastwork/expense/auth api/src/main/java/com/fastwork/expense/user api/src/test
git commit -m "fix(api): ganti password mengakhiri session lain"
```

---

### Task 5: OTP forgot-password tidak membocorkan keberadaan akun

**Files:**
- Modify: `api/src/main/java/com/fastwork/expense/email/EmailSender.java`
- Modify: `api/src/main/java/com/fastwork/expense/email/NoopEmailSender.java`
- Modify: `api/src/main/java/com/fastwork/expense/email/BrevoEmailSender.java`
- Modify: `api/src/main/java/com/fastwork/expense/auth/PasswordResetService.java:72-93`
- Create: `api/src/test/java/com/fastwork/expense/email/NoopEmailSenderTest.java`
- Test: `api/src/test/java/com/fastwork/expense/auth/ForgotPasswordFlowTest.java`

**Interfaces:**
- Consumes: `LoginRateLimiter.assertAttemptAllowedFor(email, action)` (Task 3).
- Produces: `public boolean EmailSender.isAvailable()`.

- [ ] **Step 1: Tulis test gagal — status seragam saat email mati**

Di `ForgotPasswordFlowTest.java`, tambahkan import `static org.mockito.BDDMockito.given;`, lalu
tambahkan test:

```java
@Test
void emailMatiMemberiStatusSeragamUntukEmailTerdaftarDanTidak() throws Exception {
    given(emailSender.isAvailable()).willReturn(false);
    forgotRequest(EMAIL, 503);
    forgotRequest("hantu@example.com", 503);
    assertThat(passwordResetRepository.count()).isZero();
}
```

Dan di `@BeforeEach` (`setUp`) tambahkan stub default supaya test lain tetap memakai jalur aktif:

```java
given(emailSender.isAvailable()).willReturn(true);
```

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=ForgotPasswordFlowTest test`
Expected: FAIL — `isAvailable()` belum ada di interface.

- [ ] **Step 3: Tambahkan `isAvailable()` ke interface dan implementasi**

- `EmailSender.java`: tambahkan `boolean isAvailable();` dengan Javadoc "true bila Environment ini bisa mengirim email."
- `NoopEmailSender.java`: `return false;`
- `BrevoEmailSender.java`: `return true;`

- [ ] **Step 4: Tulis test — `NoopEmailSender` menutup fail-closed**

Buat `api/src/test/java/com/fastwork/expense/email/NoopEmailSenderTest.java`:

```java
package com.fastwork.expense.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import com.fastwork.expense.common.ApiException;

class NoopEmailSenderTest {

    @Test
    void isAvailableFalse() {
        assertThat(new NoopEmailSender().isAvailable()).isFalse();
    }

    @Test
    void sendSelaluDitolakDengan503() {
        NoopEmailSender sender = new NoopEmailSender();
        assertThatThrownBy(() -> sender.send(new EmailMessage("a@b.c", "subjek", "isi")))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("belum diaktifkan");
    }
}
```

- [ ] **Step 5: Ubah `PasswordResetService.request`**

Ganti awal method:

```java
    @Transactional
    public void request(String email, String clientIp) {
        String normalized = UserService.normalizeEmail(email);
        if (!emailSender.isAvailable()) {
            throw ApiException.serviceUnavailable(
                    "Fitur email belum diaktifkan pada lingkungan ini");
        }
        rateLimiter.assertAttemptAllowedFor(normalized, "reset-request");
        // ... sisa method tidak berubah ...
    }
```

Pengecekan ketersediaan email dilakukan **sebelum** lookup user dan **sebelum** rate limit,
sehingga email mati tidak membakar budget limiter dan tidak membeda-bedakan email terdaftar
maupun tidak.

- [ ] **Step 6: Jalankan test, harus hijau**

Run: `cd api && mvn -B -ntp -Dtest=ForgotPasswordFlowTest+NoopEmailSenderTest+PasswordResetFlowTest+EmailConfigTest+BrevoEmailSenderTest test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add api/src/main/java/com/fastwork/expense/email api/src/main/java/com/fastwork/expense/auth/PasswordResetService.java api/src/test
git commit -m "fix(api):otp forgot-password tidak membocorkan keberadaan akun"
```

---

### Task 6: Passkey — biometrik wajib, origin persis, challenge sekali pakai

**Files:**
- Modify: `api/src/main/java/com/fastwork/expense/passkey/PasskeyService.java:98-103,196-204,207-273`
- Modify: `api/src/main/java/com/fastwork/expense/passkey/WebAuthnServer.java:56-69`
- Test: `api/src/test/java/com/fastwork/expense/passkey/PasskeyServiceTest.java`, `api/src/test/java/com/fastwork/expense/passkey/PasskeyFlowTest.java`

**Interfaces:**
- Consumes: `LoginRateLimiter.assertAttemptAllowedFor(email, action)` (Task 3).
- Produces: atribut session baru `PASSKEY_REGISTRATION_ISSUED_AT` dan `PASSKEY_ASSERTION_ISSUED_AT` (tipe `Long`, epoch millis).

- [ ] **Step 1: Tulis test gagal — UV wajib pada kedua ceremony**

Di `PasskeyServiceTest.java`, tambahkan:

```java
@Test
void opsiLoginMensyaratkanUserVerification() throws Exception {
    String json = service.createLoginOptions(request);
    assertThat(json).contains("\"userVerification\":\"required\"");
}

@Test
void opsiRegistrasiMensyaratkanUserVerification() throws Exception {
    String json = service.createRegistrationOptions(user, request);
    assertThat(json).contains("\"userVerification\":\"required\"");
}
```

Gunakan nama variabel/objek yang sudah dipakai test di file tersebut.

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=PasskeyServiceTest test`
Expected: FAIL — JSON berisi `"userVerification":"preferred"`.

- [ ] **Step 3: Implementasikan UV wajib**

- `PasskeyService.createLoginOptions` (baris ~201):
  `party.startAssertion(StartAssertionOptions.builder().userVerification(UserVerificationRequirement.REQUIRED).build());`
- `PasskeyService.createRegistrationOptions` (baris ~98-101): pada `AuthenticatorSelectionCriteria.builder()` ganti
  `.userVerification(UserVerificationRequirement.PREFERRED)` → `.userVerification(UserVerificationRequirement.REQUIRED)`.

- [ ] **Step 6: Tulis test gagal — origin subdomain ditolak (perilaku nyata)**

Di `api/src/test/java/com/fastwork/expense/passkey/PasskeyFlowTest.java`, tambahkan:

```java
@Test
void originSubdomainDitolak() throws Exception {
    registerPasskey(authenticator());
    MvcResult options = mockMvc.perform(withCsrf(post(BASE + "/login/options")))
            .andExpect(status().isOk())
            .andReturn();
    String challenge = challengeOf(options.getResponse().getContentAsString());
    // Seed sama dengan authenticator() agar credentialId cocok, origin memakai subdomain.
    FakeAuthenticator subdomain =
            FakeAuthenticator.create(
                    7,
                    PasskeyCredentialRepository.uuidToBytes(user.getId()).getBytes(),
                    RP_ID,
                    "http://evil.localhost:5173");
    perform(
            post(BASE + POST_LOGIN)
                    .cookie(sessionCookie(options))
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(subdomain.assertionResponseJson(challenge, false)),
            401,
            "$.code",
            "UNAUTHORIZED");
}
```

Helper yang dipakai (`registerPasskey`, `challengeOf`, `sessionCookie`, `perform`, `authenticator`,
`user`, `RP_ID`) sudah ada di file tersebut. Dengan `allowOriginSubdomain(true)` (kondisi lama)
origin `http://evil.localhost:5173` diterima karena host-nya berakhiran `.localhost`; dengan
`false` origin itu ditolak pustaka → 401.

- [ ] **Step 5: Implementasikan origin persis**

Di `WebAuthnServer.java:67`, ganti `.allowOriginSubdomain(true)` → `.allowOriginSubdomain(false)`.

- [ ] **Step 6: Tulis test gagal — challenge hangus & ada batas umur**

Di `api/src/test/java/com/fastwork/expense/passkey/PasskeyServiceTest.java` (helper
`assertionSession()` dan `assertionBody()` sudah ada di file itu), tambahkan:

```java
@Test
void challengeKedaluwarsaDitolak() throws Exception {
    MockHttpServletRequest request = assertionSession();
    request.getSession(true)
            .setAttribute(
                    "PASSKEY_ASSERTION_ISSUED_AT", System.currentTimeMillis() - 6 * 60 * 1000L);

    assertThatThrownBy(
                    () -> service.login(assertionBody(), request, new MockHttpServletResponse()))
            .isInstanceOf(ApiException.class)
            .hasMessageContaining("kedaluwarsa");
}

@Test
void challengeHangusSetelahPercobaanGagal() throws Exception {
    MockHttpServletRequest request = assertionSession();

    assertThatThrownBy(
                    () -> service.login("bukan-json", request, new MockHttpServletResponse()))
            .isInstanceOf(ApiException.class);

    assertThat(request.getSession(false).getAttribute("PASSKEY_ASSERTION_REQUEST")).isNull();
}
```

- [ ] **Step 7: Implementasikan TTL + burn challenge**

Di `PasskeyService`:

- Tambah konstanta `private static final long CHALLENGE_TTL_MS = 5 * 60 * 1000;` dan konstanta
  `SESSION_KEY_REGISTRATION_ISSUED_AT = "PASSKEY_REGISTRATION_ISSUED_AT"`,
  `SESSION_KEY_ASSERTION_ISSUED_AT = "PASSKEY_ASSERTION_ISSUED_AT"`.
- Saat `createRegistrationOptions` dan `createLoginOptions`, simpan `System.currentTimeMillis()`
  ke atribut `*_ISSUED_AT`.
- Saat membaca challenge (`completeRegistration`, `login`), **hapus atribut challenge dan atribut
  `*_ISSUED_AT` sebelum verifikasi**, lalu tolak bila `issuedAt == null` (sesi lama) atau
  `System.currentTimeMillis() - issuedAt > CHALLENGE_TTL_MS` → lempar
  `ApiException.badRequest("PASSKEY_INCOMPLETE", "Login passkey sudah kedaluwarsa. Coba lagi.")`.
- Atribut challenge tetap bertipe `String` (tidak mengganti tipe → sesi lama yang sudah ada tidak
  memicu `ClassCastException`).

- [ ] **Step 8: Rate-limit endpoint options**

Di `PasskeyService.createLoginOptions`, panggil limiter dengan aksi baru:

```java
        rateLimiter.assertAttemptAllowedFor(null, "passkey-options");
```

- [ ] **Step 9: Jalankan test terkait**

Run: `cd api && mvn -B -ntp -Dtest=PasskeyServiceTest+PasskeyFlowTest+WebAuthnServerTest test`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add api/src/main/java/com/fastwork/expense/passkey api/src/test/java/com/fastwork/expense/passkey
git commit -m "fix(api): passkey wajib biometrik, origin persis, challenge sekali pakai"
```

---

### Task 7: Sesi idle 24 jam + konfigurasi rate limit di environment

**Files:**
- Modify: `api/src/main/resources/application.yml:29-34,51-53`
- Modify: `infra/docker-compose.yml` (variabel `RATE_LIMIT_IP_PER_MINUTE` bila ada)
- Modify: `infra/.env.example` (bila memuat `RATE_LIMIT_IP_PER_MINUTE`)
- Test: `api/src/test/java/com/fastwork/expense/config/ConfigJdbcAndCsrfUnitTest.java`

**Interfaces:**
- Consumes: tidak ada.
- Produces: `spring.session.timeout` = `24h`; variabel env `RATE_LIMIT_GLOBAL_PER_MINUTE` (opsional, default 60).

- [ ] **Step 1: Tulis test gagal — timeout sesi 24 jam**

Di `ConfigJdbcAndCsrfUnitTest.java`, tambahkan:

```java
@Test
void timeoutSesiDuaPuluhEmpatJam() {
    assertThat(environment.getProperty("spring.session.timeout")).isEqualTo("24h");
}
```

Gunakan accessor `Environment` yang sudah tersedia di file tersebut.

- [ ] **Step 2: Jalankan test, harus gagal**

Run: `cd api && mvn -B -ntp -Dtest=ConfigJdbcAndCsrfUnitTest test`
Expected: FAIL — nilai masih `30d`.

- [ ] **Step 3: Ubah konfigurasi**

`application.yml`:
- `spring.session.timeout: 30d` → `24h`
- `server.servlet.session.timeout: 30d` → `24h`

- [ ] **Step 4: Rapikan variabel rate limit di environment deploy**

- `infra/docker-compose.yml`: ganti nama variabel `RATE_LIMIT_IP_PER_MINUTE` menjadi
  `RATE_LIMIT_GLOBAL_PER_MINUTE` (nilainya boleh sama, mis. `60`).
- `infra/.env.example`: ganti `RATE_LIMIT_IP_PER_MINUTE=` menjadi `RATE_LIMIT_GLOBAL_PER_MINUTE=60`.
- `api/.env` (gitignored, lokal): boleh dibiarkan — variabel lama jadi tak terpakai.

- [ ] **Step 5: Jalankan test, harus hijau**

Run: `cd api && mvn -B -ntp -Dtest=ConfigJdbcAndCsrfUnitTest test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add api/src/main/resources/application.yml infra/docker-compose.yml infra/.env.example api/src/test/java/com/fastwork/expense/config
git commit -m "fix(api): session idle 24 jam dan rapikan konfigurasi rate limit"
```

---

### Task 8: Validasi penuh + sinkronisasi memory

**Files:**
- Modify: `.agent/known-issues.md`, `.agent/configuration.md`, `.agent/decisions.md`, `.agent/task-history.md`, `.agent/README.md`

**Interfaces:**
- Consumes: seluruh task sebelumnya.
- Produces: catatan memory yang cocok dengan source final; suite API hijau.

- [ ] **Step 1: Jalankan suite API penuh**

Run: `cd api && mvn -B -ntp verify`
Expected: BUILD SUCCESS, seluruh tes hijau, JaCoCo gate LINE/BRANCH lolos (tidak boleh turun di bawah 0,996 / 0,979).

- [ ] **Step 2: Cek tidak ada drift kontrak**

Run: `git diff --stat docs/openapi.json`
Expected: keluaran kosong (tidak ada perubahan). Bila berubah, **kembalikan** `docs/openapi.json`
via `git checkout docs/openapi.json` dan periksa Annotation yang berubah.

- [ ] **Step 3: Validasi web (hanya file fungsi Pages yang berubah)**

Run: `npm --prefix web run typecheck` lalu `npm --prefix web run lint` lalu `npm --prefix web run test`
Expected: semuanya PASS. Tidak perlu `build:check` (tidak ada perubahan bundel web).

- [ ] **Step 4: Update `.agent/known-issues.md`**

Tambahkan daftar temuan audit yang **belum** dikerjakan (follow-up) dengan rujukan file:baris:
`F-01` closing_id tanpa user_id, `F-02` timeout OCR tidak terjangkau, `F-03` gambar di-decode sebelum
batas piksel, `F-04` rentang ringkasan tanpa batas, `F-05`/`F-06` import tanpa batas baris & body
10 MB dicek setelah di-buffer, `F-07`/`F-08` import 500 & validasi terlewat, `M-1` map rate-limiter
tak terbatas, `M-3` timing akun nonaktif, `M-6` OTP bocor ke log CLI, `M-8` redeem OTP tidak atomik,
`M-11` `SESSION_COOKIE_SECURE` tanpa guard, `F-11` swagger aktif saat profile prod tidak aktif,
`F-13` `file_name` dari payload, `F-15` formula injection Excel, `F-16` `q` tanpa batas panjang.
Tambahkan juga catatan bahwa bucket per-IP dihapus dan alasannya (topologi Pages).

- [ ] **Step 5: Update `.agent/configuration.md`**

Tambahkan `RATE_LIMIT_GLOBAL_PER_MINUTE` (default 60, opsional) dan hapus `RATE_LIMIT_IP_PER_MINUTE`.
Catat bahwa `server.forward-headers-strategy=none` dan IP hanya dipakai untuk log.

- [ ] **Step 6: Update `.agent/decisions.md`**

Tambahkan entri D41: "IP bukan kunci keamanan; rate limit berbasis per-email + bucket global;
session dirotasi saat login; session id hanya direkam sebagai fingerprint; passkey mewajibkan
user verification dan origin persis; session idle 24 jam."

- [ ] **Step 7: Update `.agent/task-history.md` dan `.agent/README.md`**

Catat hasil validasi nyata (jumlah tes, ukuran bundle bila relevan) dan tambahkan item antrean
baru untuk follow-up temuan audit yang tersisa.

- [ ] **Step 8: Commit**

```bash
git add .agent
git commit -m "docs(agent): catat hardening keamanan API dan follow-up audit"
```

- [ ] **Step 9: Laporan ke owner**

Sampaikan: daftar commit, hasil `mvn verify` (jumlah tes, coverage), status privatisasi repo
nested, dan **checklist manual owner**: rotasi password DB di Neon, deploy ulang image API,
`WEBAUTHN_ALLOWED_ORIGINS` tanpa wildcard subdomain.
