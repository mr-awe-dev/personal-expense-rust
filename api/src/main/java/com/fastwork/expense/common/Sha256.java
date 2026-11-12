package com.fastwork.expense.common;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * Hash SHA-256 satu-arah yang dipakai bersama: sidik jari id sesi untuk log audit dan hash kode
 * OTP pemulihan password. Nama algoritme sengaja menjadi parameter pada {@link #digest(String,
 * String)} supaya jalur error {@link NoSuchAlgorithmException} bisa diuji unit test — bukan kode
 * mati yang diam-diam menggerus gate cakupan JaCoCo.
 */
public final class Sha256 {

    /** Algoritme standar untuk sidik jari id sesi maupun hash kode OTP. */
    static final String ALGORITHM = "SHA-256";

    private Sha256() {}

    /**
     * Hash heksadesimal huruf kecil dari nilai; string kosong untuk input null/kosong.
     */
    public static String hex(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        return digest(value, ALGORITHM);
    }

    /**
     * Langkah digest yang dapat diuji: nama algoritme jadi parameter sehingga jalur error
     * {@link NoSuchAlgorithmException} bisa dipancing unit test dengan algoritme palsu.
     */
    static String digest(String value, String algorithm) {
        try {
            MessageDigest digest = MessageDigest.getInstance(algorithm);
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
