package com.ticketflow.redislab;

import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class RedisLabDtos {
    private RedisLabDtos() {}

    public record CreateSessionRequest(
        long maxMemoryBytes
    ) {}

    public record SessionInfo(
        String sessionId,
        String namespacePrefix,
        long maxMemoryBytes,
        String evictionPolicy,
        Instant expiresAt
    ) {}

    public record ExecuteCommandRequest(
        @NotBlank String sessionId,
        @NotBlank String command,
        List<String> args
    ) {}

    public record ExecuteCommandResponse(
        boolean allowed,
        String command,
        Object result,
        String error,
        long latencyMs
    ) {}

    public record EvictionPolicyRequest(
        @NotBlank String sessionId,
        @NotBlank String policy
    ) {}

    public record LabKeySummary(
        String key,
        String type,
        long ttlSeconds,
        String preview,
        long estimatedBytes
    ) {}

    public record LabMemoryMetrics(
        long usedMemoryBytes,
        long maxMemoryBytes,
        String evictionPolicy,
        long keyCount,
        long evictedKeys,
        long expiredKeys,
        boolean configSetSupported,
        String note
    ) {}

    public record LabStateResponse(
        SessionInfo session,
        LabMemoryMetrics metrics,
        List<LabKeySummary> keys,
        Map<String, String> infoStats
    ) {}
}
