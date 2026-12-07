package com.ticketflow.reservation;

import com.ticketflow.common.ConflictException;
import com.ticketflow.common.ForbiddenException;
import com.ticketflow.common.ResourceNotFoundException;
import com.ticketflow.event.EventEntity;
import com.ticketflow.event.EventRepository;
import com.ticketflow.realtime.SeatUpdatePublisher;
import com.ticketflow.venue.EventSeatEntity;
import com.ticketflow.venue.VenueRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class HoldService {
    private final EventRepository eventRepository;
    private final VenueRepository.EventSeatRepository eventSeatRepository;
    private final StringRedisTemplate appRedisTemplate;
    private final SeatUpdatePublisher seatUpdatePublisher;
    private final long holdTtlSeconds;

    public HoldService(
        EventRepository eventRepository,
        VenueRepository.EventSeatRepository eventSeatRepository,
        @Qualifier("appRedisTemplate") StringRedisTemplate appRedisTemplate,
        SeatUpdatePublisher seatUpdatePublisher,
        @Value("${ticketflow.security.hold-ttl-seconds:300}") long holdTtlSeconds
    ) {
        this.eventRepository = eventRepository;
        this.eventSeatRepository = eventSeatRepository;
        this.appRedisTemplate = appRedisTemplate;
        this.seatUpdatePublisher = seatUpdatePublisher;
        this.holdTtlSeconds = holdTtlSeconds;
    }

    public HoldDtos.HoldResponse acquireHold(UUID eventId, UUID seatId, UUID userId) {
        EventEntity event = eventRepository.findById(eventId)
            .filter(e -> e.getArchivedAt() == null && "PUBLISHED".equals(e.getStatus()))
            .orElseThrow(() -> new ResourceNotFoundException("Bookable event not found"));

        EventSeatEntity eventSeat = eventSeatRepository.findByEventIdAndSeatId(event.getId(), seatId)
            .orElseThrow(() -> new ResourceNotFoundException("Seat does not belong to this event"));

        if ("SOLD".equals(eventSeat.getStatus())) {
            throw new ConflictException("SEAT_SOLD", "Seat is already sold");
        }
        if ("UNAVAILABLE".equals(eventSeat.getStatus())) {
            throw new ConflictException("SEAT_UNAVAILABLE", "Seat is unavailable");
        }

        UUID holdId = UUID.randomUUID();
        String holdKey = RedisKeyBuilder.seatHoldKey(eventId, seatId);
        String value = userId + "|" + holdId;

        Boolean acquired;
        try {
            acquired = appRedisTemplate.opsForValue().setIfAbsent(holdKey, value, Duration.ofSeconds(holdTtlSeconds));
        } catch (Exception ex) {
            // Fail closed if Redis is unavailable
            throw new IllegalStateException("Temporary reservation service unavailable. Please retry shortly.");
        }

        if (!Boolean.TRUE.equals(acquired)) {
            throw new ConflictException("SEAT_ALREADY_HELD", "Seat is currently held by another guest");
        }

        Instant expiresAt = Instant.now().plusSeconds(holdTtlSeconds);
        String metaKey = RedisKeyBuilder.holdMetaKey(holdId);
        appRedisTemplate.opsForHash().putAll(metaKey, Map.of(
            "holdId", holdId.toString(),
            "eventId", eventId.toString(),
            "seatId", seatId.toString(),
            "userId", userId.toString(),
            "expiresAt", expiresAt.toString()
        ));
        appRedisTemplate.expire(metaKey, Duration.ofSeconds(holdTtlSeconds));

        seatUpdatePublisher.publishSeatUpdate(eventId, seatId, "HELD", expiresAt);

        return new HoldDtos.HoldResponse(holdId, eventId, seatId, expiresAt, holdTtlSeconds, "HELD");
    }

    public HoldDtos.HoldResponse getHold(UUID holdId, UUID userId) {
        String metaKey = RedisKeyBuilder.holdMetaKey(holdId);
        Map<Object, Object> meta = appRedisTemplate.opsForHash().entries(metaKey);
        if (meta.isEmpty()) {
            throw new ConflictException("HOLD_EXPIRED", "Reservation hold has expired or was released");
        }
        UUID ownerId = UUID.fromString((String) meta.get("userId"));
        if (!ownerId.equals(userId)) {
            throw new ForbiddenException("Cannot inspect another user's hold");
        }
        UUID eventId = UUID.fromString((String) meta.get("eventId"));
        UUID seatId = UUID.fromString((String) meta.get("seatId"));
        Instant expiresAt = Instant.parse((String) meta.get("expiresAt"));
        long ttl = Optional.ofNullable(appRedisTemplate.getExpire(RedisKeyBuilder.seatHoldKey(eventId, seatId)))
            .orElse(0L);
        if (ttl <= 0) {
            throw new ConflictException("HOLD_EXPIRED", "Reservation hold has expired");
        }
        return new HoldDtos.HoldResponse(holdId, eventId, seatId, expiresAt, ttl, "HELD");
    }

    public void releaseHold(UUID holdId, UUID userId) {
        String metaKey = RedisKeyBuilder.holdMetaKey(holdId);
        Map<Object, Object> meta = appRedisTemplate.opsForHash().entries(metaKey);
        if (meta.isEmpty()) {
            throw new ResourceNotFoundException("Hold not found or already expired");
        }
        UUID ownerId = UUID.fromString((String) meta.get("userId"));
        if (!ownerId.equals(userId)) {
            throw new ForbiddenException("Cannot release another user's hold");
        }
        UUID eventId = UUID.fromString((String) meta.get("eventId"));
        UUID seatId = UUID.fromString((String) meta.get("seatId"));
        String holdKey = RedisKeyBuilder.seatHoldKey(eventId, seatId);

        String currentVal = appRedisTemplate.opsForValue().get(holdKey);
        if (currentVal != null && currentVal.equals(userId + "|" + holdId)) {
            appRedisTemplate.delete(holdKey);
            seatUpdatePublisher.publishSeatUpdate(eventId, seatId, "AVAILABLE", null);
        }
        appRedisTemplate.delete(metaKey);
    }

    public void verifyHoldOwnership(UUID holdId, UUID eventId, UUID seatId, UUID userId) {
        String holdKey = RedisKeyBuilder.seatHoldKey(eventId, seatId);
        String currentVal = appRedisTemplate.opsForValue().get(holdKey);
        if (currentVal == null || !currentVal.equals(userId + "|" + holdId)) {
            throw new ConflictException("HOLD_EXPIRED", "Your temporary seat hold has expired. Please select a seat again.");
        }
    }

    public void deleteHoldAfterBooking(UUID holdId, UUID eventId, UUID seatId) {
        appRedisTemplate.delete(RedisKeyBuilder.seatHoldKey(eventId, seatId));
        appRedisTemplate.delete(RedisKeyBuilder.holdMetaKey(holdId));
    }
}
