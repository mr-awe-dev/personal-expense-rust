package com.fastwork.expense.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

import com.fastwork.expense.common.ApiException;

/**
 * Implementasi email penolak (fitur email mati): menutup fail-closed dan menandai dirinya tidak
 * tersedia supaya pemanggil bisa menjawab seragam tanpa bocor keberadaan akun.
 */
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
