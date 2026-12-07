package com.ticketflow.redislab;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/redis-lab")
@PreAuthorize("hasRole('ADMIN')")
public class RedisLabController {
    private final RedisLabService redisLabService;

    public RedisLabController(RedisLabService redisLabService) {
        this.redisLabService = redisLabService;
    }

    @PostMapping("/execute")
    public RedisLabDtos.ExecuteCommandResponse execute(
        @Valid @RequestBody RedisLabDtos.ExecuteCommandRequest request,
        Authentication authentication,
        HttpServletRequest httpReq
    ) {
        UUID adminId = (UUID) authentication.getPrincipal();
        return redisLabService.execute(adminId, request, httpReq.getRemoteAddr());
    }

    @GetMapping("/sessions/{sessionId}/keys")
    public List<RedisLabDtos.LabKeySummary> listKeys(@PathVariable String sessionId) {
        return redisLabService.scanNamespace("lab:" + sessionId + ":");
    }

    @DeleteMapping("/sessions/{sessionId}")
    public Map<String, String> resetSession(
        @PathVariable String sessionId,
        Authentication authentication,
        HttpServletRequest httpReq
    ) {
        UUID adminId = (UUID) authentication.getPrincipal();
        redisLabService.resetNamespace(adminId, sessionId, httpReq.getRemoteAddr());
        return Map.of("status", "reset", "sessionId", sessionId);
    }

    @PostMapping("/policy")
    public Map<String, String> setPolicy(
        @Valid @RequestBody RedisLabDtos.EvictionPolicyRequest request,
        Authentication authentication,
        HttpServletRequest httpReq
    ) {
        UUID adminId = (UUID) authentication.getPrincipal();
        String message = redisLabService.applyEvictionPolicy(adminId, request.sessionId(), request.policy(), httpReq.getRemoteAddr());
        return Map.of("message", message, "policy", request.policy());
    }
}
