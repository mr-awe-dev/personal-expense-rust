package com.fastwork.expense.auth;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import org.junit.jupiter.api.Test;

import com.fastwork.expense.user.ChangePasswordRequest;
import com.fastwork.expense.user.CurrentUserService;
import com.fastwork.expense.user.User;
import com.fastwork.expense.user.UserService;

/**
 * Unit test {@link AuthController} untuk jalur yang tidak terlihat dari HTTP: penetratesan id sesi
 * aktif ke {@link UserService#changePassword}. Tanpa sesi (permintaan tanpa login) tidak ada sesi
 * yang dijaga, sehingga seluruh sesi principal ikut diakhiri.
 */
class AuthControllerUnitTest {

    private static final String SESI_ID = "sesi-aktif-sekarang";

    @Test
    void changePasswordMeneruskanIdSesiYangSedangAktif() {
        UserService userService = mock(UserService.class);
        CurrentUserService currentUser = mock(CurrentUserService.class);
        User user = mock(User.class);
        when(currentUser.get()).thenReturn(user);
        HttpServletRequest request = mock(HttpServletRequest.class);
        HttpSession session = mock(HttpSession.class);
        when(session.getId()).thenReturn(SESI_ID);
        when(request.getSession(false)).thenReturn(session);

        new AuthController(
                        mock(AuthService.class),
                        userService,
                        currentUser,
                        mock(PasswordResetService.class))
                .changePassword(
                        new ChangePasswordRequest("lama-dua-belas-x", "baru-dua-belas-x"), request);

        verify(userService).changePassword(user, "lama-dua-belas-x", "baru-dua-belas-x", SESI_ID);
    }

    @Test
    void changePasswordTanpaSesiMeneruskanNull() {
        UserService userService = mock(UserService.class);
        CurrentUserService currentUser = mock(CurrentUserService.class);
        User user = mock(User.class);
        when(currentUser.get()).thenReturn(user);
        HttpServletRequest request = mock(HttpServletRequest.class);
        when(request.getSession(false)).thenReturn(null);

        new AuthController(
                        mock(AuthService.class),
                        userService,
                        currentUser,
                        mock(PasswordResetService.class))
                .changePassword(
                        new ChangePasswordRequest("lama-dua-belas-x", "baru-dua-belas-x"), request);

        verify(userService).changePassword(user, "lama-dua-belas-x", "baru-dua-belas-x", null);
    }
}
