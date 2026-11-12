package com.fastwork.expense.auth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;

/**
 * Mengakhiri sesi JDBC milik satu principal. Tabel SPRING_SESSION menyimpan SESSION_ID mentah
 * (CHAR(36)) dan PRINCIPAL_NAME sebagai indeks, jadi penghapusan cukup lewat SQL.
 */
@Component
@RequiredArgsConstructor
public class SessionInvalidator {

    private final JdbcClient jdbcClient;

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
