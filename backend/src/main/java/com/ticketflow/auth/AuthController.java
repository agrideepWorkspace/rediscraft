package com.ticketflow.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final String cookieName;
    private final boolean cookieSecure;

    public AuthController(
        AuthService authService,
        @Value("${ticketflow.security.cookie-name:tf_session}") String cookieName,
        @Value("${ticketflow.security.cookie-secure:false}") boolean cookieSecure
    ) {
        this.authService = authService;
        this.cookieName = cookieName;
        this.cookieSecure = cookieSecure;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.AuthResponse> register(
        @Valid @RequestBody AuthDtos.RegisterRequest request,
        HttpServletRequest httpReq,
        HttpServletResponse httpRes
    ) {
        AuthService.SessionResult result = authService.register(request, httpReq);
        writeSessionCookie(httpRes, result.token());
        return ResponseEntity.status(HttpStatus.CREATED).body(new AuthDtos.AuthResponse(result.profile()));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.AuthResponse> login(
        @Valid @RequestBody AuthDtos.LoginRequest request,
        HttpServletRequest httpReq,
        HttpServletResponse httpRes
    ) {
        AuthService.SessionResult result = authService.login(request, httpReq);
        writeSessionCookie(httpRes, result.token());
        return ResponseEntity.ok(new AuthDtos.AuthResponse(result.profile()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletResponse httpRes) {
        ResponseCookie cleared = ResponseCookie.from(cookieName, "")
            .httpOnly(true)
            .secure(cookieSecure)
            .sameSite("Lax")
            .path("/")
            .maxAge(0)
            .build();
        httpRes.addHeader(HttpHeaders.SET_COOKIE, cleared.toString());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public AuthDtos.UserProfileResponse me(Authentication authentication) {
        UUID userId = (UUID) authentication.getPrincipal();
        return authService.getProfile(userId);
    }

    @PatchMapping("/me")
    public AuthDtos.UserProfileResponse updateProfile(
        Authentication authentication,
        @Valid @RequestBody AuthDtos.UpdateProfileRequest request
    ) {
        UUID userId = (UUID) authentication.getPrincipal();
        return authService.updateProfile(userId, request);
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(
        Authentication authentication,
        @Valid @RequestBody AuthDtos.ChangePasswordRequest request
    ) {
        UUID userId = (UUID) authentication.getPrincipal();
        authService.changePassword(userId, request);
        return ResponseEntity.noContent().build();
    }

    private void writeSessionCookie(HttpServletResponse response, String token) {
        ResponseCookie cookie = ResponseCookie.from(cookieName, token)
            .httpOnly(true)
            .secure(cookieSecure)
            .sameSite("Lax")
            .path("/")
            .maxAge(Duration.ofDays(1))
            .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
