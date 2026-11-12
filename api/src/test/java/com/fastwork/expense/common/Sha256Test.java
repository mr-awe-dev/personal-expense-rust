package com.fastwork.expense.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.security.NoSuchAlgorithmException;

import org.junit.jupiter.api.Test;

/** Unit test helper hash SHA-256: vektor standar, input null/kosong, dan jalur error algoritme. */
class Sha256Test {

    private static final String ABC_SHA256 =
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

    private static final String EMPTY_SHA256 =
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

    @Test
    void hexSesuaiVektorStandarSha256() {
        assertThat(Sha256.hex("abc")).isEqualTo(ABC_SHA256);
        assertThat(Sha256.hex("abc")).matches("[0-9a-f]{64}");
    }

    @Test
    void hexKosongUntukInputNullAtauKosong() {
        assertThat(Sha256.hex(null)).isEmpty();
        assertThat(Sha256.hex("")).isEmpty();
        // Nilai aslinya tetap bisa dihitung lewat langkah digest.
        assertThat(Sha256.digest("", Sha256.ALGORITHM)).isEqualTo(EMPTY_SHA256);
    }

    @Test
    void digestMelemparIllegalStateExceptionUntukAlgoritmeTidakDikenal() {
        assertThatThrownBy(() -> Sha256.digest("abc", "ALGORITME-TIDAK-ADA"))
                .isInstanceOf(IllegalStateException.class)
                .hasCauseInstanceOf(NoSuchAlgorithmException.class);
    }
}
