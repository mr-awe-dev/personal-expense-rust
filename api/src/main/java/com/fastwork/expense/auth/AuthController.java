package com.fastwork.expense.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.fastwork.expense.user.ChangePasswordRequest;
import com.fastwork.expense.user.CurrentUserService;
import com.fastwork.expense.user.UserService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "Auth", description = "Login, logout, ganti password")
public class AuthController {

    private final AuthService authService;
    private final UserService userService;
    private final CurrentUserService currentUser;

    public AuthController(
            AuthService authService, UserService userService, CurrentUserService currentUser) {
        this.authService = authService;
        this.userService = userService;
        this.currentUser = currentUser;
    }

    @PostMapping("/login")
    @Operation(summary = "Masuk dengan email + password")
    public LoginResponse login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse) {
        return authService.login(request, httpRequest, httpResponse);
    }

    @PostMapping("/logout")
    @Operation(summary = "Akhiri sesi pada perangkat ini")
    public void logout(HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        authService.logout(httpRequest, httpResponse);
    }

    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Ganti password milik pengguna yang sedang masuk")
    public void changePassword(@Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(
                currentUser.get(), request.currentPassword(), request.newPassword());
    }
}
