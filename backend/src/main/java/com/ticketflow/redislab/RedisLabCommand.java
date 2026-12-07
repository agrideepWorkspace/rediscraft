package com.ticketflow.redislab;

import java.util.Set;

public enum RedisLabCommand {
    SET,
    GET,
    INCR,
    DECR,
    EXPIRE,
    TTL,
    PTTL,
    EXISTS,
    DEL,
    HSET,
    HGETALL,
    LPUSH,
    LRANGE,
    SADD,
    SMEMBERS,
    INFO,
    SCAN;

    private static final Set<String> BLOCKED_NAMES = Set.of(
        "FLUSHALL", "FLUSHDB", "SHUTDOWN", "DEBUG", "MODULE",
        "EVAL", "EVALSHA", "SCRIPT", "CONFIG", "CLIENT", "ACL", "SLAVEOF", "REPLICAOF", "KEYS"
    );

    public static RedisLabCommand parseAllowed(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("Command is required");
        }
        String upper = raw.trim().toUpperCase();
        if (BLOCKED_NAMES.contains(upper)) {
            throw new SecurityException("Blocked Redis command: " + upper + " is forbidden by server policy.");
        }
        try {
            return RedisLabCommand.valueOf(upper);
        } catch (IllegalArgumentException ex) {
            throw new SecurityException("Command not in allowlist: " + upper);
        }
    }
}
