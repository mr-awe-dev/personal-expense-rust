package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.fastwork.expense.common.ApiException;
import com.fastwork.expense.email.EmailSender;
import com.fastwork.expense.user.UserRepository;
import com.fastwork.expense.user.UserService;

/** Unit test PasswordResetService untuk jalur yang tidak bisa dijangkau lewat HTTP. */
class PasswordResetServiceUnitTest {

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
}
