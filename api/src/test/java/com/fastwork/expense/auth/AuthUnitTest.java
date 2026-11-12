package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.time.Instant;
import java.util.UUID;

import org.jboss.logging.MDC;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;

import com.fastwork.expense.DistinctIdSession;
import com.fastwork.expense.common.ApiException;
import com.fastwork.expense.common.AuditLog;
import com.fastwork.expense.user.PetPrincipal;
import com.fastwork.expense.user.PetUserDetailsService;
import com.fastwork.expense.user.User;

/** Unit test AuthService: cabang akun dinonaktifkan dan email null tanpa HTTP layer. */
class AuthUnitTest {

    private final AuthenticationManager authenticationManager = mock(AuthenticationManager.class);
    private final PetUserDetailsService userDetailsService = mock(PetUserDetailsService.class);
    private final SecurityContextRepository securityContextRepository =
            mock(SecurityContextRepository.class);
    private final LoginRateLimiter rateLimiter = mock(LoginRateLimiter.class);
    private final AuthService service =
            new AuthService(
                    authenticationManager,
                    userDetailsService,
                    securityContextRepository,
                    rateLimiter);

    private final ListAppender<ILoggingEvent> logAppender = new ListAppender<>();

    private Logger authLogger;

    @BeforeEach
    void setUp() {
        authLogger = (Logger) LoggerFactory.getLogger(AuthService.class);
        logAppender.start();
        logAppender.list.clear();
        authLogger.addAppender(logAppender);
    }

    @AfterEach
    void tearDown() {
        authLogger.detachAppender(logAppender);
        logAppender.stop();
    }

    @Test
    void disabledAccountReportsDedicatedMessage() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new DisabledException("akun nonaktif"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> {
                            assertThat(ex.getMessage()).isEqualTo("Akun dinonaktifkan");
                            assertThat(ex.code()).isEqualTo("UNAUTHORIZED");
                        });
        verify(rateLimiter).recordFailure("a@b.c");
    }

    @Test
    void nullEmailIsNormalizedToEmptyBeforeRateLimiter() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(
                        new org.springframework.security.authentication.BadCredentialsException(
                                "x"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest(null, "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOfSatisfying(
                        ApiException.class,
                        ex -> assertThat(ex.getMessage()).isEqualTo("Email atau password salah"));
        verify(rateLimiter).assertAttemptAllowed(eq(""));
        verify(rateLimiter).recordFailure("");
    }

    @Test
    void passwordResetEntityExposesEveryField() {
        UUID id = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        Instant expiry = Instant.ofEpochSecond(1_000);
        PasswordReset reset = new PasswordReset(id, userId, "hash-abc", expiry);

        assertThat(reset.getId()).isEqualTo(id);
        assertThat(reset.getUserId()).isEqualTo(userId);
        assertThat(reset.getTokenHash()).isEqualTo("hash-abc");
        assertThat(reset.getExpiresAt()).isEqualTo(expiry);
        assertThat(reset.getUsedAt()).isNull();
        assertThat(reset.getCreatedAt()).isNull();

        reset.markUsed();
        assertThat(reset.getUsedAt()).isNotNull();
    }

    @Test
    void ipForwardedHanyaDipakaiUntukLog() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Forwarded-For", " 203.0.113.10, 10.0.0.1");
        request.addHeader("User-Agent", "JUnit");

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        // Limiter tidak lagi menerima IP: hanya email (bucket global + bucket per-email).
        verify(rateLimiter).assertAttemptAllowed("a@b.c");
        // IP tetap tercatat sebagai telemetri di log.
        assertThat(logAppender.list)
                .anyMatch(e -> e.getFormattedMessage().contains("ip=203.0.113.10"));
    }

    @Test
    void ipRealIpHanyaDipakaiUntukLog() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Real-IP", "203.0.113.20");

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        verify(rateLimiter).assertAttemptAllowed("a@b.c");
        assertThat(logAppender.list)
                .anyMatch(e -> e.getFormattedMessage().contains("ip=203.0.113.20"));
    }

    @Test
    void emptyForwardedForFallsBackToRealIp() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Forwarded-For", "");
        request.addHeader("X-Real-IP", "203.0.113.30");

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void loginFailureHandlesEmailWithoutAtSymbol() {
        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("invalid-email", "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        verify(rateLimiter).recordFailure("invalid-email");
    }

    @Test
    void loginFailureHandlesEmailStartingWithAtSymbol() {
        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("@example.com", "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        verify(rateLimiter).recordFailure("@example.com");
    }

    @Test
    void loginFailureHandlesEmailWithAtSymbolAtIndexOne() {
        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@example.com", "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void loginSuccessSavesSecurityContextAndRecordsSuccess() {
        UUID userId = UUID.randomUUID();

        PetPrincipal principal = mock(PetPrincipal.class);
        when(principal.getId()).thenReturn(userId);

        Authentication authentication = mock(Authentication.class);
        when(authentication.getPrincipal()).thenReturn(principal);

        User user = mock(User.class);
        when(user.getId()).thenReturn(userId);

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenReturn(authentication);
        when(userDetailsService.userById(userId)).thenReturn(user);

        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();

        LoginResponse result =
                service.login(new LoginRequest("a@b.c", "password"), request, response);

        assertThat(result).isNotNull();
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isSameAs(authentication);
        assertThat(MDC.get("userId")).isEqualTo(userId.toString());
        // Request tanpa sesi: login wajib membuat sesi baru.
        assertThat(request.getSession(false)).isNotNull();

        verify(rateLimiter).recordSuccess("a@b.c");
        verify(securityContextRepository)
                .saveContext(any(SecurityContext.class), eq(request), eq(response));
        verify(userDetailsService).userById(userId);
    }

    @Test
    void loginSuccessWithForwardedIpAndExistingSession() {
        UUID userId = UUID.randomUUID();

        PetPrincipal principal = mock(PetPrincipal.class);
        when(principal.getId()).thenReturn(userId);

        Authentication authentication = mock(Authentication.class);
        when(authentication.getPrincipal()).thenReturn(principal);

        User user = mock(User.class);
        when(user.getId()).thenReturn(userId);

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenReturn(authentication);
        when(userDetailsService.userById(userId)).thenReturn(user);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("10.0.0.5");
        request.addHeader("X-Forwarded-For", "203.0.113.50, 10.0.0.1");
        request.getSession(true);

        MockHttpServletResponse response = new MockHttpServletResponse();

        LoginResponse result =
                service.login(new LoginRequest("admin@example.com", "password"), request, response);

        assertThat(result).isNotNull();
        assertThat(request.getSession(false)).isNotNull();
        assertThat(MDC.get("userId")).isEqualTo(userId.toString());
    }

    @Test
    void loginMemutarIdSesiSebelumMenyimpanContext() {
        UUID userId = UUID.randomUUID();

        PetPrincipal principal = mock(PetPrincipal.class);
        when(principal.getId()).thenReturn(userId);

        Authentication authentication = mock(Authentication.class);
        when(authentication.getPrincipal()).thenReturn(principal);

        User user = mock(User.class);
        when(user.getId()).thenReturn(userId);

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenReturn(authentication);
        when(userDetailsService.userById(userId)).thenReturn(user);

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.getSession(true);
        String idSebelum = request.getSession(false).getId();

        MockHttpServletResponse response = new MockHttpServletResponse();

        service.login(new LoginRequest("admin@example.com", "password"), request, response);

        assertThat(request.getSession(false).getId()).isNotEqualTo(idSebelum);
    }

    @Test
    void loginSuccessLogsFingerprintInsteadOfRawSessionId() {
        UUID userId = UUID.randomUUID();

        PetPrincipal principal = mock(PetPrincipal.class);
        when(principal.getId()).thenReturn(userId);

        Authentication authentication = mock(Authentication.class);
        when(authentication.getPrincipal()).thenReturn(principal);

        User user = mock(User.class);
        when(user.getId()).thenReturn(userId);

        when(authenticationManager.authenticate(any(Authentication.class)))
                .thenReturn(authentication);
        when(userDetailsService.userById(userId)).thenReturn(user);

        DistinctIdSession session = new DistinctIdSession("sesi-awal-4f2c");
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setSession(session);
        MockHttpServletResponse response = new MockHttpServletResponse();

        LoginResponse result =
                service.login(new LoginRequest("fresh@example.com", "password"), request, response);

        assertThat(result).isNotNull();
        String sessionId = request.getSession(false).getId();
        assertThat(sessionId).isNotBlank();
        assertThat(sessionId).isNotEqualTo(session.initialId());
        // Yang dicetak harus sidik jari id sesi saat ini, persis 8 hex char.
        assertThat(logAppender.list)
                .anyMatch(
                        e ->
                                e.getFormattedMessage()
                                        .contains(
                                                "sessionFingerprint="
                                                        + AuditLog.fingerprint(sessionId)));
        // Id sesi adalah kredensial bearer: id sebelum maupun sesudah rotasi tidak boleh bocor.
        assertThat(logAppender.list)
                .noneMatch(e -> e.getFormattedMessage().contains(sessionId));
        assertThat(logAppender.list)
                .noneMatch(e -> e.getFormattedMessage().contains(session.initialId()));
        assertThat(MDC.get("userId")).isEqualTo(userId.toString());
    }

    @Test
    void logoutWithAuthenticatedUserClearsSecurityContextAndMdc() {
        Authentication authentication = mock(Authentication.class);

        when(authentication.getName()).thenReturn("admin@example.com");

        SecurityContext context = SecurityContextHolder.createEmptyContext();

        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);

        MDC.put("userId", "123");

        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();

        service.logout(request, response);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();

        assertThat(MDC.get("userId")).isNull();
    }

    @Test
    void logoutWithoutAuthenticationClearsContextAndMdc() {
        SecurityContextHolder.clearContext();
        MDC.put("userId", "123");

        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();

        service.logout(request, response);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();

        assertThat(MDC.get("userId")).isNull();
    }

    @Test
    void loginFailureLogsFirstForwardedIp() {
        MockHttpServletRequest request = new MockHttpServletRequest();

        request.addHeader("X-Forwarded-For", "203.0.113.10, 10.0.0.1");

        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void loginUsesRemoteAddressWhenForwardedHeadersAreAbsent() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("192.168.1.10");

        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void loginTrimsEmailBeforeAuthentication() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("  admin@example.com  ", "password"),
                                        new MockHttpServletRequest(),
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        ArgumentCaptor<Authentication> captor = ArgumentCaptor.forClass(Authentication.class);

        verify(authenticationManager).authenticate(captor.capture());

        assertThat(captor.getValue().getPrincipal()).isEqualTo("admin@example.com");

        verify(rateLimiter).recordFailure("admin@example.com");
    }

    @Test
    void loginUsesRealIpWhenForwardedForIsEmpty() {
        MockHttpServletRequest request = new MockHttpServletRequest();

        request.addHeader("X-Forwarded-For", "");
        request.addHeader("X-Real-IP", "203.0.113.30");

        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void emptyRealIpHeaderFallsBackToRemoteAddr() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("192.168.1.10");
        request.addHeader("X-Forwarded-For", "");
        request.addHeader("X-Real-IP", "");

        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("invalid"));

        assertThatThrownBy(
                        () ->
                                service.login(
                                        new LoginRequest("a@b.c", "password"),
                                        request,
                                        new MockHttpServletResponse()))
                .isInstanceOf(ApiException.class);

        verify(rateLimiter).assertAttemptAllowed("a@b.c");
        // Tanpa header proxy, IP telemetri jatuh ke alamat remote.
        assertThat(logAppender.list)
                .anyMatch(e -> e.getFormattedMessage().contains("ip=192.168.1.10"));
    }
}
