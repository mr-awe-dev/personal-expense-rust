package com.fastwork.expense.common;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Format atribut audit untuk log: masking email (PII) dan resolusi IP klien di balik proxy
 * (Caddy/Docker memantulkan `X-Forwarded-For`/`X-Real-IP`). Dipakai bersama oleh log login,
 * reset password, dan rate limiter.
 */
public final class AuditLog {

    private AuditLog() {}

    /**
     * Masking email agar log tidak menyimpan PII utuh; "admin@fastwork.co" ->
     * "a***@fastwork.co". Input tanpa "@" dianggap bukan email dan seluruhnya ditutup.
     */
    public static String maskEmail(String email) {
        if (email == null || !email.contains("@")) {
            return "***";
        }
        int atIndex = email.indexOf("@");
        if (atIndex <= 1) {
            return "***" + email.substring(atIndex);
        }
        return email.charAt(0) + "***" + email.substring(atIndex);
    }

    /**
     * IP asli klien: hop pertama dari {@code X-Forwarded-For}, lalu {@code X-Real-IP}, terakhir
     * alamat remote langsung (IP internal Docker saat di belakang reverse proxy).
     */
    public static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp;
        }
        return request.getRemoteAddr();
    }

    /**
     * Sidik jari satu-arah untuk korelasi log tanpa bocor kredensial: 8 hex char pertama dari
     * SHA-256 nilai asal. Nilai balik tidak dapat dibalik ke session id.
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
}
