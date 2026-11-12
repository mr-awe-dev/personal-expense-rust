package com.fastwork.expense.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.Base64;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fastwork.expense.PostgresIntegrationTest;
import com.fastwork.expense.user.User;
import com.fastwork.expense.user.UserRepository;
import com.fastwork.expense.user.UserService;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthFlowTest extends PostgresIntegrationTest {

    private static final String PASSWORD = "kpassword-12345";
    private static final String CSRF_COOKIE = "XSRF-TOKEN";
    private static final String CSRF_HEADER = "X-XSRF-TOKEN";
    private static final String SESSION_COOKIE = "PET_SESSION";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private UserService userService;
    @Autowired private JdbcClient jdbcClient;

    private User user;

    @BeforeEach
    void setUp() {
        userRepository.deleteAll();
        user = userService.createUser("Pemilik@Example.com ", PASSWORD);
    }

    @Test
    void healthIsPublic() throws Exception {
        mockMvc.perform(get("/api/v1/health")).andExpect(status().isOk());
    }

    @Test
    void meRequiresAuthentication() throws Exception {
        mockMvc.perform(get("/api/v1/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void loginRejectsWrongPassword() throws Exception {
        mockMvc.perform(
                        withCsrf(post("/api/v1/auth/login"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"email":"pemilik@example.com","password":"salah-sekali-123"}""")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.message").value("Email atau password salah"));
    }

    @Test
    void loginRejectsBlankFields() throws Exception {
        mockMvc.perform(
                        withCsrf(post("/api/v1/auth/login"))
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"email":"","password":""}""")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors").isArray());
    }

    @Test
    void loginSetsSessionAndProfileIsReadable() throws Exception {
        Cookie session = login("PEMILIK@example.com", PASSWORD, 200);

        assertThat(session).isNotNull();

        mockMvc.perform(get("/api/v1/me").cookie(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(user.getEmail()))
                .andExpect(jsonPath("$.timezone").value("Asia/Jakarta"))
                .andExpect(jsonPath("$.role").value("OWNER"));
    }

    @Test
    void mutationsRequireCsrfToken() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(
                        patch("/api/v1/me")
                                .cookie(session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"timezone":"Asia/Makassar"}""")))
                .andExpect(status().isForbidden());
    }

    @Test
    void updateProfileChangesTimezoneAndDailyLimit() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(
                        authorized(patch("/api/v1/me"), session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"timezone":"Asia/Makassar","dailyLimit":75000}""")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.timezone").value("Asia/Makassar"))
                .andExpect(jsonPath("$.dailyLimit").value(75000));
    }

    @Test
    void updateProfileRejectsUnknownTimezone() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(
                        authorized(patch("/api/v1/me"), session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"timezone":"Mars/Olympus"}""")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TIMEZONE"));
    }

    @Test
    void changePasswordRequiresCurrentPasswordAndTakesEffect() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(
                        authorized(post("/api/v1/auth/change-password"), session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"currentPassword":"password-salah-123","newPassword":"password-baru-12345"}""")))
                .andExpect(status().isBadRequest());

        mockMvc.perform(
                        authorized(post("/api/v1/auth/change-password"), session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"currentPassword":"%s","newPassword":"password-baru-12345"}"""
                                                        .formatted(PASSWORD))))
                .andExpect(status().isNoContent());

        login("pemilik@example.com", PASSWORD, 401);
        login("pemilik@example.com", "password-baru-12345", 200);
    }

    @Test
    void changePasswordRejectsShortPassword() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(
                        authorized(post("/api/v1/auth/change-password"), session)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(
                                        json(
                                                """
                    {"currentPassword":"%s","newPassword":"pendek"}"""
                                                        .formatted(PASSWORD))))
                .andExpect(status().isBadRequest());
    }

    /**
     * Ganti password harus: (1) mengakhiri sesi milik perangkat lain, (2) memutar id sesi perangkat
     * yang meminta sehingga cookie lamanya ikut mati, (3) menjaga perangkat yang meminta tetap
     * terautentikasi lewat cookie baru di response.
     */
    @Test
    void gantiPasswordMengakhiriSessionLainDanMerotasiIdSesiPermintaan() throws Exception {
        Cookie perangkatLain = login("pemilik@example.com", PASSWORD, 200);
        Cookie perangkatIni = login("pemilik@example.com", PASSWORD, 200);
        // Id sesi pada cookie harus sama dengan SESSION_ID di SPRING_SESSION; kalau tidak,
        // pengecualian "keep" tidak akan pernah bekerja.
        String primaryIdSendiri = primaryIdSesi(idSesiMentah(perangkatIni));
        assertThat(primaryIdSendiri).isNotNull();

        MvcResult hasil =
                mockMvc.perform(
                                authorized(post("/api/v1/auth/change-password"), perangkatIni)
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json(
                                                        """
                    {"currentPassword":"%s","newPassword":"PasswordBaru12345"}"""
                                                                .formatted(PASSWORD))))
                        .andExpect(status().isNoContent())
                        .andReturn();

        // Response memuat cookie sesi baru: id sesi sudah dirotasi.
        Cookie sesiBaru = sessionCookie(hasil);
        assertThat(sesiBaru).isNotNull();
        assertThat(sesiBaru.getValue()).isNotEqualTo(perangkatIni.getValue());

        // Cookie lama perangkat ini tidak lagi otoritatif.
        mockMvc.perform(get("/api/v1/me").cookie(perangkatIni))
                .andExpect(status().isUnauthorized());
        // Cookie baru dari response tetap sah: pengguna tidak logout karena ganti password.
        mockMvc.perform(get("/api/v1/me").cookie(sesiBaru)).andExpect(status().isOk());
        // Perangkat lain ikut mati.
        mockMvc.perform(get("/api/v1/me").cookie(perangkatLain))
                .andExpect(status().isUnauthorized());
        // Password baru berlaku untuk login baru.
        login("pemilik@example.com", "PasswordBaru12345", 200);

        // Baris sesi perangkat lain benar-benar dihapus dari database.
        assertThat(primaryIdSesi(idSesiMentah(perangkatLain))).isNull();
        // Baris sesi sendiri tidak dihapus lalu dibuat ulang: primary id tetap sama, hanya
        // SESSION_ID yang berubah karena rotasi.
        assertThat(primaryIdSesi(idSesiMentah(perangkatIni))).isNull();
        assertThat(primaryIdSesi(idSesiMentah(sesiBaru))).isEqualTo(primaryIdSendiri);
    }

    @Test
    void logoutInvalidatesSession() throws Exception {
        Cookie session = login("pemilik@example.com", PASSWORD, 200);

        mockMvc.perform(authorized(post("/api/v1/auth/logout"), session))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/me").cookie(session)).andExpect(status().isUnauthorized());
    }

    @Test
    void loginMematahkanSesiLamaDanMenggantiIdSesi() throws Exception {
        // Sesi pertama: sesi yang sudah ada sebelum login kedua.
        Cookie sesiLama = login("pemilik@example.com", PASSWORD, 200);
        assertThat(sesiLama).isNotNull();
        String idLama = sesiLama.getValue();

        // Login kedua sambil membawa cookie sesi lama: id sesi wajib dirotasi.
        Cookie sesiBaru = login("pemilik@example.com", PASSWORD, 200, sesiLama);
        assertThat(sesiBaru).isNotNull();
        assertThat(sesiBaru.getValue()).isNotEqualTo(idLama);

        // Sesi lama harus mati: cookie lama tidak lagi otoritatif (anti session fixation).
        mockMvc.perform(get("/api/v1/me").cookie(sesiLama)).andExpect(status().isUnauthorized());
        // Sesi hasil rotasi yang berlaku.
        mockMvc.perform(get("/api/v1/me").cookie(sesiBaru))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(user.getEmail()));
    }

    @Test
    void csrfCookieIsIssuedToBrowser() throws Exception {
        mockMvc.perform(get("/api/v1/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(cookie().exists(CSRF_COOKIE))
                .andExpect(cookie().httpOnly(CSRF_COOKIE, false));
    }

    @Test
    void duplicateEmailIsRejected() {
        org.assertj.core.api.Assertions.assertThatThrownBy(
                        () -> userService.createUser("PEMILIK@example.com", PASSWORD))
                .isInstanceOf(com.fastwork.expense.common.ApiException.class)
                .hasMessageContaining("sudah terdaftar");
    }

    private Cookie login(String email, String password, int expectedStatus) throws Exception {
        return login(email, password, expectedStatus, null);
    }

    /**
     * Login sambil membawa cookie sesi yang sudah ada — meniru penyerang yang sudah menanam cookie
     * sesi sebelum pengguna login. Id sesi hasil login harus berbeda dan sesi lama harus mati.
     */
    private Cookie login(String email, String password, int expectedStatus, Cookie session)
            throws Exception {
        MockHttpServletRequestBuilder builder =
                withCsrf(post("/api/v1/auth/login"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                json(
                                        """
                        {"email":"%s","password":"%s"}"""
                                                .formatted(email, password)));
        if (session != null) {
            builder.cookie(session);
        }
        MvcResult result = mockMvc.perform(builder).andReturn();
        assertThat(result.getResponse().getStatus()).isEqualTo(expectedStatus);
        return sessionCookie(result);
    }

    private MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder)
            throws Exception {
        Cookie csrf = csrfCookie();
        return builder.cookie(csrf).header(CSRF_HEADER, csrf.getValue());
    }

    private MockHttpServletRequestBuilder authorized(
            MockHttpServletRequestBuilder builder, Cookie session) throws Exception {
        Cookie csrf = csrfCookie();
        return builder.cookie(session, csrf).header(CSRF_HEADER, csrf.getValue());
    }

    private Cookie csrfCookie() throws Exception {
        MvcResult probe = mockMvc.perform(get("/api/v1/me")).andReturn();
        for (Cookie cookie : probe.getResponse().getCookies()) {
            if (CSRF_COOKIE.equals(cookie.getName())) {
                return cookie;
            }
        }
        throw new IllegalStateException("Cookie " + CSRF_COOKIE + " tidak dibuat");
    }

    private Cookie sessionCookie(MvcResult result) {
        for (Cookie cookie : result.getResponse().getCookies()) {
            if (SESSION_COOKIE.equals(cookie.getName())) {
                return cookie;
            }
        }
        return null;
    }

    /** Primary key baris SPRING_SESSION untuk id sesi tertentu, null bila baris tidak ada. */
    private String primaryIdSesi(String sessionId) {
        return jdbcClient
                .sql("select PRIMARY_ID from SPRING_SESSION where SESSION_ID = :sessionId")
                .param("sessionId", sessionId)
                .query(String.class)
                .optional()
                .orElse(null);
    }

    /**
     * Id sesi mentah. Nilai cookie PET_SESSION adalah Base64 dari id sesi (DefaultCookieSerializer
     * Spring Session memakai Base64 secara default), sedangkan kolom SESSION_ID menyimpan id
     * mentahnya; HttpSession.getId() juga mengembalikan id mentah itu.
     */
    private String idSesiMentah(Cookie session) {
        return new String(Base64.getDecoder().decode(session.getValue()), StandardCharsets.UTF_8);
    }

    private String json(String raw) throws Exception {
        return objectMapper.writeValueAsString(objectMapper.readTree(raw));
    }
}
