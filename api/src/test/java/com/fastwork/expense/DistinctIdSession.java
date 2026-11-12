package com.fastwork.expense;

import java.util.UUID;

import org.springframework.mock.web.MockHttpSession;

/**
 * Sesi mock dengan id khas untuk menguji kebocoran id sesi ke log. Id bawaan {@code MockHttpSession}
 * cuma angka pendek ("4") yang bisa saja muncul di UUID/IP/fingerprint pada baris log yang sama,
 * sehingga assertion "id mentah tidak bocor" jadi tidak bermakna.
 *
 * <p>Id setelah rotasi dibuat benar-benar berbeda dari id awal (bukan sekadar akhiran), supaya
 * kebocoran id awal tidak tersembunyi di balik id akhir. Kedua id tetap diperiksa oleh test.
 */
public final class DistinctIdSession extends MockHttpSession {

    private final String initialId;

    private String id;

    /**
     * @param initialId id sesi sebelum rotasi; pakai huruf non-heksadesimal agar tidak mungkin
     *     muncul sebagai substring di id rotasi
     */
    public DistinctIdSession(String initialId) {
        super();
        this.initialId = initialId;
        this.id = initialId;
    }

    /** Id sesi sebelum rotasi. */
    public String initialId() {
        return initialId;
    }

    @Override
    public String getId() {
        return id;
    }

    @Override
    public String changeSessionId() {
        // Bentuk "rotasi-<uuid>" tidak memuat id awal: uuid hanya berisi karakter heksadesimal,
        // sedangkan id awal pada test memuat huruf seperti "sesi".
        this.id = "rotasi-" + UUID.randomUUID();
        return this.id;
    }
}
