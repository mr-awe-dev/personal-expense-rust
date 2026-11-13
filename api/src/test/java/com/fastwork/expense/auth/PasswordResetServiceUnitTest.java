package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.fastwork.expense.common.ApiException;
import com.fastwork.expense.email.EmailSender;
import com.fastwork.expense.user.User;
import com.fastwork.expense.user.UserRepository;
import com.fastwork.expense.user.UserRole;
import com.fastwork.expense.user.UserService;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

/** Unit test PasswordResetService untuk jalur yang tidak bisa dijangkau lewat HTTP. */
class PasswordResetServiceUnitTest {

    private final ListAppender<ILoggingEvent> logAppender = new ListAppender<>();

    private Logger serviceLogger;

    @BeforeEach
    void setUpLog() {
        serviceLogger = (Logger) LoggerFactory.getLogger(PasswordResetService.class);
        logAppender.start();
        serviceLogger.addAppender(logAppender);
    }

    @AfterEach
    void tearDownLog() {
        serviceLogger.detachAppender(logAppender);
        logAppender.stop();
    }

    private PasswordResetService service(UserRepository userRepository) {
        return service(userRepository, mock(LoginRateLimiter.class));
    }

    private PasswordResetService service(
            UserRepository userRepository, LoginRateLimiter rateLimiter) {
        return new PasswordResetService(
                mock(PasswordResetRepository.class),
                userRepository,
                mock(UserService.class),
                mock(PasswordEncoder.class),
                rateLimiter,
                mock(SessionInvalidator.class),
                emailSender(true));
    }

    /** Mock EmailSender dengan status ketersediaan yang dikehendaki tes. */
    private static EmailSender emailSender(boolean available) {
        EmailSender sender = mock(EmailSender.class);
        given(sender.isAvailable()).willReturn(Boolean.valueOf(available));
        return sender;
    }

    /** Service dengan fitur email mati (pengirim email tidak tersedia). */
    private static PasswordResetService serviceDenganEmailMati() {
        return new PasswordResetService(
                mock(PasswordResetRepository.class),
                mock(UserRepository.class),
                mock(UserService.class),
                mock(PasswordEncoder.class),
                mock(LoginRateLimiter.class),
                mock(SessionInvalidator.class),
                emailSender(false));
    }

    /** Pesan log level WARN yang dihasilkan service. */
    private List<String> pesanWarn() {
        return logAppender.list.stream()
                .filter(event -> event.getLevel() == Level.WARN)
                .map(ILoggingEvent::getFormattedMessage)
                .toList();
    }

    @Test
    void issueUnknownEmailReturnsNotFound() {
        UserRepository userRepository = mock(UserRepository.class);
        when(userRepository.findByEmail(any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service(userRepository).issue("hilang@contoh.com"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> {
                            assertThat(ex.code()).isEqualTo("NOT_FOUND");
                            assertThat(ex.getMessage()).contains("hilang@contoh.com");
                        });
    }

    @Test
    void normalizeCodeHandlesNullTrimAndUppercase() {
        assertThat(PasswordResetService.normalizeCode(null)).isEmpty();
        assertThat(PasswordResetService.normalizeCode("  ab-cd2 ")).isEqualTo("AB-CD2");
    }

    @Test
    void sha256HexMatchesKnownVector() {
        assertThat(PasswordResetService.sha256Hex("abc"))
                .isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    @Test
    void codeTtlIsThirtyMinutes() {
        assertThat(PasswordResetService.CODE_TTL.toMinutes()).isEqualTo(30);
    }

    @Test
    void otpRangeIsEightDigitNumeric() {
        assertThat(PasswordResetService.OTP_SPAN).isEqualTo(90_000_000);
        assertThat(PasswordResetService.OTP_MIN_INCLUSIVE + PasswordResetService.OTP_SPAN)
                .isEqualTo(100_000_000);
    }

    /**
     * Permintaan kode dan penukaran kode memakai dua aksi terpisah, jadi bucket per-email untuk
     * "reset-request" tidak ikut menghabiskan kuota "reset-consume" (dan sebaliknya). Limiter tidak
     * lagi menerima IP: kuncinya email + aksi.
     */
    @Test
    void requestDanConsumeMemakaiAksiTerpisah() {
        LoginRateLimiter rateLimiter = mock(LoginRateLimiter.class);
        PasswordResetService service = service(mock(UserRepository.class), rateLimiter);

        service.request("  Pelaku@Contoh.COM  ", "203.0.113.9");
        verify(rateLimiter).assertAttemptAllowedFor("pelaku@contoh.com", "reset-request");

        assertThatThrownBy(
                        () ->
                                service.consume(
                                        new ResetPasswordRequest(
                                                "pelaku@contoh.com",
                                                "12345678",
                                                "password-baru-12345"),
                                        "203.0.113.9"))
                .isInstanceOf(ApiException.class);
        verify(rateLimiter).assertAttemptAllowedFor("pelaku@contoh.com", "reset-consume");
        verify(rateLimiter).recordFailure("pelaku@contoh.com", "reset-consume");
    }

    /**
     * Saat fitur email mati, permintaan ditolak 503 tanpa menyentuh limiter dan tanpa lookup
     * pengguna — jawaban sama untuk email terdaftar maupun tidak, dan kuota limiter tidak terbakar
     * oleh permintaan yang memang tidak bisa dilayani.
     */
    @Test
    void requestSaatEmailMatiDitolak503TanpaMembakarLimiter() {
        LoginRateLimiter rateLimiter = mock(LoginRateLimiter.class);
        UserRepository userRepository = mock(UserRepository.class);
        PasswordResetService service =
                new PasswordResetService(
                        mock(PasswordResetRepository.class),
                        userRepository,
                        mock(UserService.class),
                        mock(PasswordEncoder.class),
                        rateLimiter,
                        mock(SessionInvalidator.class),
                        emailSender(false));

        assertThatThrownBy(() -> service.request("pelaku@contoh.com", "203.0.113.9"))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> {
                            assertThat(ex.code()).isEqualTo("SERVICE_UNAVAILABLE");
                            assertThat(ex.getMessage()).contains("belum diaktifkan");
                        });
        verify(rateLimiter, never()).assertAttemptAllowedFor(any(), any());
        verify(userRepository, never()).findByEmail(any());
    }

    /**
     * Kegagalan provider email tidak boleh mengubah jawaban HTTP: service tidak melempar, sehingga
     * endpoint menjawab 204 sama seperti alamat tidak terdaftar (anti enumerasi). Kode OTP tetap
     * terbit dan kegagalannya tercatat di log untuk operator.
     */
    @Test
    void requestSaatProviderGagalTetapNormalDanTercatatDiLog() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = new User(UUID.randomUUID(), "pelaku@contoh.com", "hash", UserRole.OWNER);
        when(userRepository.findByEmail(any())).thenReturn(Optional.of(user));
        PasswordResetRepository resetRepository = mock(PasswordResetRepository.class);
        EmailSender sender = emailSender(true);
        willThrow(ApiException.serviceUnavailable("Gagal mengirim email kode pemulihan"))
                .given(sender)
                .send(any());
        PasswordResetService service =
                new PasswordResetService(
                        resetRepository,
                        userRepository,
                        mock(UserService.class),
                        mock(PasswordEncoder.class),
                        mock(LoginRateLimiter.class),
                        mock(SessionInvalidator.class),
                        sender);

        // Tidak melempar — pemanggil melihat jawaban normal (204), bukan error.
        service.request("pelaku@contoh.com", "203.0.113.9");

        // Kode OTP tetap terbit walau surat gagal terkirim.
        verify(resetRepository).save(any());
        // Kegagalan terlihat oleh operator lewat log.
        assertThat(pesanWarn()).anyMatch(pesan -> pesan.contains("gagal kirim email"));
    }

    /**
     * Peringatan "fitur email mati" harus terlihat oleh operator, tetapi endpoint publik tidak
     * boleh membanjiri log: satu baris per jeda, jumlah permintaan yang tertahan dilaporkan pada
     * peringatan berikutnya.
     */
    @Test
    void peringatanFiturEmailMatiDijedaTidakTiapPermintaan() {
        PasswordResetService service = serviceDenganEmailMati();

        for (int i = 0; i < 3; i++) {
            assertThatThrownBy(() -> service.request("pelaku@contoh.com", "203.0.113.9"))
                    .isInstanceOf(ApiException.class);
        }
        // Tiga permintaan, satu baris peringatan.
        assertThat(pesanWarn()).hasSize(1);
        assertThat(pesanWarn().get(0)).contains("belum diaktifkan");

        // Setelah jeda dilewati, peringatan berikutnya keluar lagi dan melaporkan jumlah yang
        // tertahan.
        service.setDisabledWarningInterval(Duration.ZERO);
        assertThatThrownBy(() -> service.request("pelaku@contoh.com", "203.0.113.9"))
                .isInstanceOf(ApiException.class);
        assertThat(pesanWarn()).hasSize(2);
        assertThat(pesanWarn().get(1)).contains("2");
    }
}
