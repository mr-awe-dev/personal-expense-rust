package com.fastwork.expense.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.lang.Nullable;
import org.springframework.stereotype.Component;

import com.fastwork.expense.common.ApiException;
import com.fastwork.expense.common.AuditLog;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.EstimationProbe;

import lombok.extern.slf4j.Slf4j;

/**
 * Rate limiter percobaan login: batas global per menit untuk seluruh percobaan, batas per-email per
 * jendela 15 menit, dan delay progresif per-email setelah kegagalan (reset saat sukses). In-memory,
 * per instance.
 *
 * <p>IP klien TIDAK lagi menjadi kunci bucket mana pun: di balik reverse proxy, header {@code
 * X-Forwarded-For} bisa dikendalikan penyerang sehingga kunci berbasis IP bisa dilewati dengan
 * memutar header. IP hanya dipakai sebagai telemetri di log, bukan sebagai kunci keamanan.
 */
@Component
@ConfigurationProperties(prefix = "app.rate-limit")
@Slf4j
public class LoginRateLimiter {

    /** Email selalu di-mask di log karena limiter menerima input mentah dari form login. */
    private static final String EMAIL_LOG = "email={}, action={}";

    private static final Duration EMAIL_WINDOW = Duration.ofMinutes(15);

    private boolean enabled = true;
    private int globalRequestsPerMinute = 60;
    private int emailRequestsPerWindow = 5;
    private long delayBaseMs = 500;
    private long delayMaxMs = 8000;

    /**
     * Bucket global: satu instance untuk seluruh percobaan (bukan per-key). Sengaja non-final
     * karena dibangun ulang saat {@link #setGlobalRequestsPerMinute(int)} dipanggil.
     */
    private volatile Bucket globalBucket = fixedWindowBucket(60, Duration.ofMinutes(1));

    private final Map<String, EmailState> emailStates = new ConcurrentHashMap<>();

    private static final class EmailState {
        volatile Bucket attempts;
        volatile Instant nextAllowedAt = Instant.EPOCH;
        volatile int consecutiveFailures;
    }

    /** Pemeriksaan percobaan login biasa (aksi default {@code login}). */
    public void assertAttemptAllowed(String email) {
        assertAttemptAllowedFor(email, "login");
    }

    /**
     * Pemeriksaan percobaan masuk untuk aksi tertentu. Bucket global selalu dikonsumsi; bucket
     * per-email hanya diperiksa bila email tersedia (login passkey tidak membawa email).
     */
    public void assertAttemptAllowedFor(@Nullable String email, String action) {
        if (!enabled) {
            return;
        }
        if (!globalBucket.tryConsume(1)) {
            log.warn("Rate limit global (per menit): action={}", action);
            throw ApiException.rateLimited(60, "Terlalu banyak percobaan masuk. Coba lagi nanti.");
        }
        if (email == null || email.isBlank()) {
            return;
        }
        String emailKey = email.trim().toLowerCase(Locale.ROOT) + '#' + action;
        EmailState state = emailStates.computeIfAbsent(emailKey, key -> new EmailState());
        synchronized (state) {
            if (state.attempts == null) {
                state.attempts = fixedWindowBucket(emailRequestsPerWindow, EMAIL_WINDOW);
            }
        }
        if (!state.attempts.tryConsume(1)) {
            EstimationProbe probe = state.attempts.estimateAbilityToConsume(1);
            long seconds =
                    Math.max(1, (probe.getNanosToWaitForRefill() + 999_999_999L) / 1_000_000_000L);
            log.warn(
                    "Rate limit email per jendela: " + EMAIL_LOG + ", waitSeconds={}",
                    AuditLog.maskEmail(email),
                    action,
                    seconds);
            throw ApiException.rateLimited(
                    seconds,
                    "Terlalu banyak percobaan " + action + " untuk email ini. Coba lagi nanti.");
        }
        Instant now = Instant.now();
        Instant allowed = state.nextAllowedAt;
        if (now.isBefore(allowed)) {
            long seconds = Math.max(1, Duration.between(now, allowed).toSeconds());
            log.warn(
                    "Delay progresif aktif: " + EMAIL_LOG + ", waitSeconds={}",
                    AuditLog.maskEmail(email),
                    action,
                    seconds);
            throw ApiException.rateLimited(seconds, "Tunggu beberapa detik sebelum mencoba lagi.");
        }
    }

    public void recordFailure(String email) {
        recordFailure(email, "login");
    }

    public void recordFailure(String email, String action) {
        if (!enabled || email == null || email.isBlank()) {
            return;
        }
        EmailState state =
                emailStates.computeIfAbsent(
                        email.trim().toLowerCase(Locale.ROOT) + '#' + action,
                        key -> new EmailState());
        synchronized (state) {
            state.consecutiveFailures = Math.min(state.consecutiveFailures + 1, 10);
            long delayMs = delayFor(state.consecutiveFailures);
            state.nextAllowedAt = delayMs <= 0 ? Instant.EPOCH : Instant.now().plusMillis(delayMs);
        }
    }

    public void recordSuccess(String email) {
        recordSuccess(email, "login");
    }

    public void recordSuccess(String email, String action) {
        if (!enabled || email == null || email.isBlank()) {
            return;
        }
        EmailState state =
                emailStates.computeIfAbsent(
                        email.trim().toLowerCase(Locale.ROOT) + '#' + action,
                        key -> new EmailState());
        synchronized (state) {
            state.consecutiveFailures = 0;
            state.nextAllowedAt = Instant.EPOCH;
        }
    }

    public String normalizeEmail(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private long delayFor(int consecutiveFailures) {
        long base = Math.max(0, delayBaseMs);
        long max = Math.max(base, delayMaxMs);
        if (base <= 0) {
            return 0;
        }
        long scaled = base * (1L << Math.min(Math.max(consecutiveFailures - 1, 0), 20));
        return Math.min(scaled, max);
    }

    private static Bucket fixedWindowBucket(int capacity, Duration window) {
        Bandwidth limit =
                Bandwidth.builder().capacity(capacity).refillIntervally(capacity, window).build();
        return Bucket.builder().addLimit(limit).build();
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    /** Mengatur kapasitas bucket global per menit; bucket dibangun ulang dengan nilai baru. */
    public void setGlobalRequestsPerMinute(int globalRequestsPerMinute) {
        this.globalRequestsPerMinute = globalRequestsPerMinute;
        this.globalBucket = fixedWindowBucket(globalRequestsPerMinute, Duration.ofMinutes(1));
    }

    public void setEmailRequestsPerWindow(int emailRequestsPerWindow) {
        this.emailRequestsPerWindow = emailRequestsPerWindow;
    }

    public void setDelayBaseMs(long delayBaseMs) {
        this.delayBaseMs = delayBaseMs;
    }

    public void setDelayMaxMs(long delayMaxMs) {
        this.delayMaxMs = delayMaxMs;
    }
}
