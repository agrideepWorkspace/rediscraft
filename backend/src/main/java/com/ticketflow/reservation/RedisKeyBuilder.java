package com.ticketflow.reservation;

import java.util.UUID;

public final class RedisKeyBuilder {
    private RedisKeyBuilder() {}

    public static String seatHoldKey(UUID eventId, UUID seatId) {
        return "tf:hold:" + eventId + ":" + seatId;
    }

    public static String holdMetaKey(UUID holdId) {
        return "tf:hold-meta:" + holdId;
    }

    public static String eventCacheKey(UUID eventId) {
        return "tf:event:" + eventId;
    }

    public static String eventSeatsCacheKey(UUID eventId) {
        return "tf:event-seats:" + eventId;
    }

    public static String loginRateLimitKey(String bucket) {
        return "tf:ratelimit:login:" + bucket;
    }

    public static String labKeyPrefix(String sessionId) {
        return "lab:" + sessionId + ":";
    }
}
