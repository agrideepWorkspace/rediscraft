package com.ticketflow.redislab;

import com.ticketflow.admin.AdminAuditService;
import com.ticketflow.reservation.RedisKeyBuilder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.connection.DataType;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class RedisLabService {
    private static final Set<String> SUPPORTED_POLICIES = Set.of(
        "noeviction", "allkeys-lru", "allkeys-lfu", "volatile-ttl"
    );

    private final StringRedisTemplate labRedisTemplate;
    private final AdminAuditService auditService;
    private final int maxValueBytes;
    private final int maxSessionTtlSeconds;

    public RedisLabService(
        @Qualifier("labRedisTemplate") StringRedisTemplate labRedisTemplate,
        AdminAuditService auditService,
        @Value("${ticketflow.redis.lab.max-value-bytes:4096}") int maxValueBytes,
        @Value("${ticketflow.redis.lab.max-session-ttl-seconds:1800}") int maxSessionTtlSeconds
    ) {
        this.labRedisTemplate = labRedisTemplate;
        this.auditService = auditService;
        this.maxValueBytes = maxValueBytes;
        this.maxSessionTtlSeconds = maxSessionTtlSeconds;
    }

    public RedisLabDtos.ExecuteCommandResponse execute(
        UUID adminId,
        RedisLabDtos.ExecuteCommandRequest req,
        String ip
    ) {
        long start = System.currentTimeMillis();
        RedisLabCommand cmd;
        try {
            cmd = RedisLabCommand.parseAllowed(req.command());
        } catch (SecurityException | IllegalArgumentException ex) {
            auditService.log(adminId, "REDIS_LAB_BLOCKED_COMMAND", "REDIS_LAB", req.sessionId(),
                Map.of("command", req.command(), "reason", ex.getMessage()), ip);
            return new RedisLabDtos.ExecuteCommandResponse(false, req.command(), null, ex.getMessage(),
                System.currentTimeMillis() - start);
        }

        List<String> args = req.args() != null ? req.args() : List.of();
        String prefix = RedisKeyBuilder.labKeyPrefix(req.sessionId());
        Object output;

        switch (cmd) {
            case SET -> {
                requireArgs(args, 2);
                String key = scopedKey(prefix, args.get(0));
                String val = args.get(1);
                enforceSize(key, val);
                labRedisTemplate.opsForValue().set(key, val, Duration.ofSeconds(maxSessionTtlSeconds));
                output = "OK";
            }
            case GET -> {
                requireArgs(args, 1);
                output = labRedisTemplate.opsForValue().get(scopedKey(prefix, args.get(0)));
            }
            case INCR -> {
                requireArgs(args, 1);
                String key = scopedKey(prefix, args.get(0));
                output = labRedisTemplate.opsForValue().increment(key);
                labRedisTemplate.expire(key, Duration.ofSeconds(maxSessionTtlSeconds));
            }
            case DECR -> {
                requireArgs(args, 1);
                String key = scopedKey(prefix, args.get(0));
                output = labRedisTemplate.opsForValue().decrement(key);
            }
            case EXPIRE -> {
                requireArgs(args, 2);
                long seconds = Long.parseLong(args.get(1));
                if (seconds < 1 || seconds > maxSessionTtlSeconds) {
                    throw new IllegalArgumentException("TTL must be between 1 and " + maxSessionTtlSeconds + " seconds");
                }
                output = Boolean.TRUE.equals(labRedisTemplate.expire(scopedKey(prefix, args.get(0)), Duration.ofSeconds(seconds))) ? 1 : 0;
            }
            case TTL -> {
                requireArgs(args, 1);
                output = labRedisTemplate.getExpire(scopedKey(prefix, args.get(0)));
            }
            case PTTL -> {
                requireArgs(args, 1);
                output = labRedisTemplate.execute((RedisConnection conn) ->
                    conn.keyCommands().pTtl(scopedKey(prefix, args.get(0)).getBytes(StandardCharsets.UTF_8)));
            }
            case EXISTS -> {
                requireArgs(args, 1);
                output = Boolean.TRUE.equals(labRedisTemplate.hasKey(scopedKey(prefix, args.get(0)))) ? 1 : 0;
            }
            case DEL -> {
                requireArgs(args, 1);
                output = Boolean.TRUE.equals(labRedisTemplate.delete(scopedKey(prefix, args.get(0)))) ? 1 : 0;
            }
            case HSET -> {
                requireArgs(args, 3);
                String key = scopedKey(prefix, args.get(0));
                enforceSize(key, args.get(2));
                labRedisTemplate.opsForHash().put(key, args.get(1), args.get(2));
                labRedisTemplate.expire(key, Duration.ofSeconds(maxSessionTtlSeconds));
                output = 1;
            }
            case HGETALL -> {
                requireArgs(args, 1);
                output = labRedisTemplate.opsForHash().entries(scopedKey(prefix, args.get(0)));
            }
            case LPUSH -> {
                requireArgs(args, 2);
                String key = scopedKey(prefix, args.get(0));
                enforceSize(key, args.get(1));
                output = labRedisTemplate.opsForList().leftPush(key, args.get(1));
                labRedisTemplate.expire(key, Duration.ofSeconds(maxSessionTtlSeconds));
            }
            case LRANGE -> {
                requireArgs(args, 3);
                output = labRedisTemplate.opsForList().range(
                    scopedKey(prefix, args.get(0)), Long.parseLong(args.get(1)), Long.parseLong(args.get(2)));
            }
            case SADD -> {
                requireArgs(args, 2);
                String key = scopedKey(prefix, args.get(0));
                enforceSize(key, args.get(1));
                output = labRedisTemplate.opsForSet().add(key, args.get(1));
                labRedisTemplate.expire(key, Duration.ofSeconds(maxSessionTtlSeconds));
            }
            case SMEMBERS -> {
                requireArgs(args, 1);
                output = labRedisTemplate.opsForSet().members(scopedKey(prefix, args.get(0)));
            }
            case SCAN -> {
                output = scanNamespace(prefix);
            }
            case INFO -> {
                String section = args.isEmpty() ? "memory" : args.get(0).toLowerCase();
                if (!Set.of("memory", "stats", "server").contains(section)) {
                    throw new SecurityException("Only INFO memory, stats, or server sections are permitted.");
                }
                output = labRedisTemplate.execute((RedisConnection conn) -> conn.serverCommands().info(section));
            }
        }

        auditService.log(adminId, "REDIS_LAB_EXECUTE", "REDIS_LAB", req.sessionId(),
            Map.of("command", cmd.name()), ip);

        return new RedisLabDtos.ExecuteCommandResponse(true, cmd.name(), output, null,
            System.currentTimeMillis() - start);
    }

    public List<RedisLabDtos.LabKeySummary> scanNamespace(String prefix) {
        List<RedisLabDtos.LabKeySummary> result = new ArrayList<>();
        labRedisTemplate.execute((RedisConnection conn) -> {
            ScanOptions opts = ScanOptions.scanOptions().match(prefix + "*").count(100).build();
            try (Cursor<byte[]> cursor = conn.keyCommands().scan(opts)) {
                while (cursor.hasNext() && result.size() < 200) {
                    String fullKey = new String(cursor.next(), StandardCharsets.UTF_8);
                    DataType type = labRedisTemplate.type(fullKey);
                    Long ttl = labRedisTemplate.getExpire(fullKey);
                    String preview = switch (type) {
                        case STRING -> labRedisTemplate.opsForValue().get(fullKey);
                        case HASH -> String.valueOf(labRedisTemplate.opsForHash().entries(fullKey));
                        case LIST -> String.valueOf(labRedisTemplate.opsForList().range(fullKey, 0, 5));
                        case SET -> String.valueOf(labRedisTemplate.opsForSet().members(fullKey));
                        default -> "<" + type.code() + ">";
                    };
                    result.add(new RedisLabDtos.LabKeySummary(
                        fullKey, type.code(), ttl != null ? ttl : -1L,
                        preview != null && preview.length() > 120 ? preview.substring(0, 120) + "..." : preview,
                        fullKey.length() + (preview != null ? preview.length() : 0)
                    ));
                }
            }
            return null;
        });
        return result;
    }

    public void resetNamespace(UUID adminId, String sessionId, String ip) {
        String prefix = RedisKeyBuilder.labKeyPrefix(sessionId);
        List<RedisLabDtos.LabKeySummary> keys = scanNamespace(prefix);
        if (!keys.isEmpty()) {
            labRedisTemplate.delete(keys.stream().map(RedisLabDtos.LabKeySummary::key).toList());
        }
        auditService.log(adminId, "REDIS_LAB_RESET_SESSION", "REDIS_LAB", sessionId,
            Map.of("deletedKeys", keys.size()), ip);
    }

    public String applyEvictionPolicy(UUID adminId, String sessionId, String policy, String ip) {
        if (!SUPPORTED_POLICIES.contains(policy)) {
            throw new IllegalArgumentException("Unsupported policy: " + policy);
        }
        try {
            labRedisTemplate.execute((RedisConnection conn) -> {
                conn.serverCommands().setConfig("maxmemory-policy", policy);
                return null;
            });
            auditService.log(adminId, "REDIS_LAB_SET_POLICY", "REDIS_LAB", sessionId,
                Map.of("policy", policy), ip);
            return "Applied maxmemory-policy=" + policy + " on dedicated lab Redis.";
        } catch (Exception ex) {
            return "Managed Redis environment restricted CONFIG SET: " + ex.getMessage();
        }
    }

    private String scopedKey(String prefix, String userKey) {
        if (userKey == null || userKey.isBlank() || userKey.contains("*") || userKey.contains(" ")) {
            throw new IllegalArgumentException("Invalid key name");
        }
        String sanitized = userKey.startsWith(prefix) ? userKey : prefix + userKey;
        if (!sanitized.startsWith(prefix)) {
            throw new SecurityException("Access denied outside lab namespace " + prefix);
        }
        return sanitized;
    }

    private void enforceSize(String key, String value) {
        if (key.length() > 128) {
            throw new IllegalArgumentException("Key length exceeds 128 bytes");
        }
        if (value != null && value.getBytes(StandardCharsets.UTF_8).length > maxValueBytes) {
            throw new IllegalArgumentException("Value exceeds max allowed " + maxValueBytes + " bytes");
        }
    }

    private void requireArgs(List<String> args, int expected) {
        if (args.size() < expected) {
            throw new IllegalArgumentException("Expected at least " + expected + " argument(s)");
        }
    }
}
