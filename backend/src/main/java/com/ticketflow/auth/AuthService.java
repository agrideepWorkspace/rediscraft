package com.ticketflow.auth;

import com.ticketflow.common.ConflictException;
import com.ticketflow.common.ForbiddenException;
import com.ticketflow.common.ResourceNotFoundException;
import com.ticketflow.reservation.RedisKeyBuilder;
import com.ticketflow.user.UserEntity;
import com.ticketflow.user.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final StringRedisTemplate appRedisTemplate;

    public AuthService(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        JwtTokenProvider jwtTokenProvider,
        @Qualifier("appRedisTemplate") StringRedisTemplate appRedisTemplate
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.appRedisTemplate = appRedisTemplate;
    }

    @Transactional
    public SessionResult register(AuthDtos.RegisterRequest req, HttpServletRequest httpReq) {
        enforceRateLimit("register:" + clientIp(httpReq), 20);
        if (!req.acceptedTerms()) {
            throw new IllegalArgumentException("You must accept the terms of service");
        }
        String normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("EMAIL_ALREADY_EXISTS", "An account with this email already exists");
        }
        Instant now = Instant.now();
        UserEntity user = new UserEntity();
        user.setId(UUID.randomUUID());
        user.setFullName(req.fullName().trim());
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole("CUSTOMER");
        user.setStatus("ACTIVE");
        user.setCreatedAt(now);
        user.setUpdatedAt(now);
        userRepository.save(user);

        String token = jwtTokenProvider.createToken(user.getId(), user.getEmail(), user.getRole());
        return new SessionResult(toProfile(user), token);
    }

    public SessionResult login(AuthDtos.LoginRequest req, HttpServletRequest httpReq) {
        enforceRateLimit(clientIp(httpReq), 25);
        String normalizedEmail = req.email().trim().toLowerCase(Locale.ROOT);
        UserEntity user = userRepository.findByEmailIgnoreCase(normalizedEmail)
            .orElseThrow(() -> new ForbiddenException("Invalid email or password"));
        if (!"ACTIVE".equals(user.getStatus()) || !passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ForbiddenException("Invalid email or password");
        }
        String token = jwtTokenProvider.createToken(user.getId(), user.getEmail(), user.getRole());
        return new SessionResult(toProfile(user), token);
    }

    public AuthDtos.UserProfileResponse getProfile(UUID userId) {
        UserEntity user = userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return toProfile(user);
    }

    @Transactional
    public AuthDtos.UserProfileResponse updateProfile(UUID userId, AuthDtos.UpdateProfileRequest req) {
        UserEntity user = userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        user.setFullName(req.fullName().trim());
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
        return toProfile(user);
    }

    @Transactional
    public void changePassword(UUID userId, AuthDtos.ChangePasswordRequest req) {
        UserEntity user = userRepository.findById(userId)
            .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        if (!passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw new ForbiddenException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setUpdatedAt(Instant.now());
        userRepository.save(user);
    }

    private void enforceRateLimit(String bucket, int maxPerMinute) {
        try {
            String key = RedisKeyBuilder.loginRateLimitKey(bucket);
            Long count = appRedisTemplate.opsForValue().increment(key);
            if (count != null && count == 1L) {
                appRedisTemplate.expire(key, Duration.ofSeconds(60));
            }
            if (count != null && count > maxPerMinute) {
                throw new ConflictException("RATE_LIMITED", "Too many authentication attempts. Please wait a minute.");
            }
        } catch (ConflictException ex) {
            throw ex;
        } catch (Exception ignored) {
            // Do not block auth if Redis rate-limit counter is transiently degraded
        }
    }

    private String clientIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        return forwarded != null && !forwarded.isBlank() ? forwarded.split(",")[0].trim() : req.getRemoteAddr();
    }

    private AuthDtos.UserProfileResponse toProfile(UserEntity user) {
        return new AuthDtos.UserProfileResponse(user.getId(), user.getFullName(), user.getEmail(), user.getRole(), user.getCreatedAt());
    }

    public record SessionResult(AuthDtos.UserProfileResponse profile, String token) {}
}
