package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Locale;

import org.junit.jupiter.api.Test;

import com.fastwork.expense.common.ApiException;

/**
 * Rate limiter murni unit: bucket global, jendela per-email, delay progresif, dan util. Limiter
 * tidak lagi memakai IP klien sebagai kunci — kunci bucket hanya email (per aksi) dan bucket global
 * bersama, sedangkan IP hanya dipakai sebagai telemetri di log.
 */
class LoginRateLimiterUnitTest {

    private LoginRateLimiter limiter(
            int globalPerMinute, int emailPerWindow, long baseMs, long maxMs) {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(globalPerMinute);
        limiter.setEmailRequestsPerWindow(emailPerWindow);
        limiter.setDelayBaseMs(baseMs);
        limiter.setDelayMaxMs(maxMs);
        return limiter;
    }

    @Test
    void disabledLimiterAllowsEverything() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(false);
        for (int i = 0; i < 100; i++) {
            limiter.assertAttemptAllowed("a@b.c");
        }
        limiter.recordFailure("a@b.c");
        limiter.assertAttemptAllowed("a@b.c");
    }

    @Test
    void bucketGlobalBerbatasUntukSemuaPercobaan() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(2);
        assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "login"))
                .doesNotThrowAnyException();
        assertThatCode(() -> limiter.assertAttemptAllowedFor("d@e.f", "login"))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("g@h.i", "login"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> {
                            assertThat(ex.code()).isEqualTo("RATE_LIMITED");
                            assertThat(ex.retryAfterSeconds()).isEqualTo(60L);
                        });
    }

    @Test
    void bucketPerEmailTerpisahDariBucketGlobal() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(10);
        limiter.setEmailRequestsPerWindow(1);
        assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "login"))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("a@b.c", "login"))
                .isInstanceOf(ApiException.class);
        // Email lain masih boleh: bucket global belum habis.
        assertThatCode(() -> limiter.assertAttemptAllowedFor("d@e.f", "login"))
                .doesNotThrowAnyException();
    }

    @Test
    void bucketPerEmailTerpisahPerAksi() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(100);
        limiter.setEmailRequestsPerWindow(1);
        // Aksi berbeda pada email yang sama memakai bucket terpisah.
        assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "reset-request"))
                .doesNotThrowAnyException();
        assertThatCode(() -> limiter.assertAttemptAllowedFor("a@b.c", "reset-consume"))
                .doesNotThrowAnyException();
        // Tiap aksi kehabisan kapasitasnya sendiri.
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("a@b.c", "reset-request"))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("a@b.c", "reset-consume"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void emailKosongHanyaKenaBucketGlobal() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(1);
        assertThatCode(() -> limiter.assertAttemptAllowedFor(null, "passkey-login"))
                .doesNotThrowAnyException();
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor(null, "passkey-login"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void emailBlankHanyaKenaBucketGlobal() {
        LoginRateLimiter limiter = new LoginRateLimiter();
        limiter.setEnabled(true);
        limiter.setGlobalRequestsPerMinute(10);
        // Email spasi kosong tidak pernah memakai bucket per-email, hanya bucket global.
        assertThatCode(() -> limiter.assertAttemptAllowedFor("   ", "login"))
                .doesNotThrowAnyException();
        assertThatCode(() -> limiter.assertAttemptAllowedFor("   ", "login"))
                .doesNotThrowAnyException();
    }

    @Test
    void emailWindowBlocksAfterCapacity() {
        LoginRateLimiter limiter = limiter(1000, 2, 0, 0);
        limiter.assertAttemptAllowedFor("jeda@b.c", "login");
        limiter.assertAttemptAllowedFor("jeda@b.c", "login");
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("jeda@b.c", "login"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> {
                            assertThat(ex.code()).isEqualTo("RATE_LIMITED");
                            assertThat(ex.retryAfterSeconds()).isGreaterThanOrEqualTo(1L);
                        });
    }

    @Test
    void progressiveDelayGatesNextAttemptUntilWindow() {
        LoginRateLimiter limiter = limiter(1000, 100, 5000, 8000);
        limiter.recordFailure("lambat@b.c");
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("lambat@b.c", "login"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex ->
                                assertThat(ex.getMessage())
                                        .isEqualTo("Tunggu beberapa detik sebelum mencoba lagi."));

        limiter.recordSuccess("lambat@b.c");
        assertThatCode(() -> limiter.assertAttemptAllowedFor("lambat@b.c", "login"))
                .doesNotThrowAnyException();
    }

    @Test
    void zeroBaseDelayKeepsAttemptImmediate() {
        LoginRateLimiter limiter = limiter(1000, 100, 0, 8000);
        limiter.recordFailure("nol@b.c");
        assertThatCode(() -> limiter.assertAttemptAllowedFor("nol@b.c", "login"))
                .doesNotThrowAnyException();
    }

    @Test
    void manyFailuresCapExponentAndDelayMax() {
        LoginRateLimiter limiter = limiter(1000, 1000, 100, 150);
        for (int i = 0; i < 30; i++) {
            limiter.recordFailure("banjir@b.c");
        }
        assertThatThrownBy(() -> limiter.assertAttemptAllowedFor("banjir@b.c", "login"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void recordAndSuccessIgnoreBlankOrNullEmails() {
        LoginRateLimiter limiter = limiter(10, 10, 500, 8000);
        limiter.recordFailure(null);
        limiter.recordFailure("  ");
        limiter.recordSuccess(null);
        limiter.recordSuccess("  ");
        // kunci baru HANYA lewat recordSuccess → computeIfAbsent membuat EmailState
        limiter.recordSuccess("hanya-sukses@b.c");
        limiter.recordFailure("aksi@b.c", "reset");
        limiter.recordSuccess("aksi@b.c", "reset");
        assertThat(limiter.normalizeEmail("  A@B.com ")).isEqualTo("a@b.com");
        assertThat(limiter.normalizeEmail(null)).isEmpty();
    }

    @Test
    void stateKeyIsCaseInsensitivePerAction() {
        LoginRateLimiter limiter = limiter(1000, 100, 4000, 8000);
        limiter.recordFailure("Campur@Contoh.COM");
        assertThatThrownBy(
                        () ->
                                limiter.assertAttemptAllowedFor(
                                        "campur@contoh.com".toUpperCase(Locale.ROOT), "login"))
                .isInstanceOf(ApiException.class);
    }
}
