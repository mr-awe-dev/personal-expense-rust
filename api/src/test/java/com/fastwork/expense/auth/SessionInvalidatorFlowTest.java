package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;

import com.fastwork.expense.PostgresIntegrationTest;

/**
 * Uji tingkat SQL untuk {@link SessionInvalidator}. Tabel SPRING_SESSION menyimpan id sesi mentah
 * di kolom SESSION_ID dan principal di PRINCIPAL_NAME, jadi pengecualian sesi yang sedang aktif
 * harus membandingkan kolom SESSION_ID — bukan kolom lain.
 */
@SpringBootTest
@ActiveProfiles("test")
class SessionInvalidatorFlowTest extends PostgresIntegrationTest {

    private static final String PRINCIPAL = "sesi-penghapus@example.com";

    @Autowired private JdbcClient jdbcClient;
    @Autowired private SessionInvalidator sessionInvalidator;

    @BeforeEach
    void setUp() {
        hapusSesiPrincipal();
    }

    @Test
    void invalidateAllMenghapusSeluruhSesiMilikPrincipal() {
        insertSesi(UUID.randomUUID().toString());
        insertSesi(UUID.randomUUID().toString());

        int terhapus = sessionInvalidator.invalidateAll(PRINCIPAL);

        assertThat(terhapus).isEqualTo(2);
        assertThat(jumlahSesi()).isZero();
    }

    /** Sesi yang sedang aktif harus selamat; sesi lain milik principal yang sama ikut mati. */
    @Test
    void invalidateOthersMenjagaSesiYangSedangAktif() {
        String sesiAktif = UUID.randomUUID().toString();
        insertSesi(sesiAktif);
        insertSesi(UUID.randomUUID().toString());
        insertSesi(UUID.randomUUID().toString());

        int terhapus = sessionInvalidator.invalidateOthers(PRINCIPAL, sesiAktif);

        assertThat(terhapus).isEqualTo(2);
        assertThat(jumlahSesi()).isEqualTo(1);
        assertThat(sesiAda(sesiAktif)).isTrue();
    }

    /** Tanpa id sesi yang dijaga, semua sesi principal ikut dihapus. */
    @Test
    void invalidateOthersTanpaIdSesiMenghapusSemua() {
        insertSesi(UUID.randomUUID().toString());
        insertSesi(UUID.randomUUID().toString());

        assertThat(sessionInvalidator.invalidateOthers(PRINCIPAL, null)).isEqualTo(2);
        assertThat(jumlahSesi()).isZero();

        insertSesi(UUID.randomUUID().toString());
        assertThat(sessionInvalidator.invalidateOthers(PRINCIPAL, "   ")).isEqualTo(1);
        assertThat(jumlahSesi()).isZero();
    }

    /** Sesi milik principal lain tidak boleh ikut terhapus. */
    @Test
    void invalidateOthersTidakMenyentuhSesiPrincipalLain() {
        String principalLain = "sesi-lain@example.com";
        insertSesi(UUID.randomUUID().toString(), principalLain);
        insertSesi(UUID.randomUUID().toString());

        int terhapus = sessionInvalidator.invalidateOthers(PRINCIPAL, null);

        assertThat(terhapus).isEqualTo(1);
        assertThat(jumlahSesi()).isZero();
        assertThat(
                        jdbcClient
                                .sql(
                                        "select count(*) from SPRING_SESSION where PRINCIPAL_NAME = :p")
                                .param("p", principalLain)
                                .query(Integer.class)
                                .single())
                .isEqualTo(1);
        jdbcClient
                .sql("delete from SPRING_SESSION where PRINCIPAL_NAME = :p")
                .param("p", principalLain)
                .update();
    }

    private void insertSesi(String sessionId) {
        insertSesi(sessionId, PRINCIPAL);
    }

    private void insertSesi(String sessionId, String principal) {
        long sekarang = System.currentTimeMillis();
        jdbcClient
                .sql(
                        "insert into SPRING_SESSION (PRIMARY_ID, SESSION_ID, CREATION_TIME,"
                                + " LAST_ACCESS_TIME, MAX_INACTIVE_INTERVAL, EXPIRY_TIME,"
                                + " PRINCIPAL_NAME) values (:primaryId, :sessionId, :now, :now,"
                                + " 1800, :expiry, :principal)")
                .param("primaryId", sessionId)
                .param("sessionId", sessionId)
                .param("now", sekarang)
                .param("expiry", sekarang + 1_800_000L)
                .param("principal", principal)
                .update();
    }

    private int jumlahSesi() {
        return jdbcClient
                .sql("select count(*) from SPRING_SESSION where PRINCIPAL_NAME = :p")
                .param("p", PRINCIPAL)
                .query(Integer.class)
                .single();
    }

    private boolean sesiAda(String sessionId) {
        return jdbcClient
                        .sql("select count(*) from SPRING_SESSION where SESSION_ID = :s")
                        .param("s", sessionId)
                        .query(Integer.class)
                        .single()
                > 0;
    }

    private void hapusSesiPrincipal() {
        jdbcClient
                .sql("delete from SPRING_SESSION where PRINCIPAL_NAME = :p")
                .param("p", PRINCIPAL)
                .update();
    }
}
