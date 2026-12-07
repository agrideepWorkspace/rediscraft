package com.ticketflow.admin;

import com.ticketflow.booking.BookingEntity;
import com.ticketflow.booking.BookingRepository;
import com.ticketflow.common.ConflictException;
import com.ticketflow.common.ResourceNotFoundException;
import com.ticketflow.event.EventEntity;
import com.ticketflow.event.EventRepository;
import com.ticketflow.event.EventService;
import com.ticketflow.realtime.SeatUpdatePublisher;
import com.ticketflow.user.UserRepository;
import com.ticketflow.venue.EventSeatEntity;
import com.ticketflow.venue.VenueEntity;
import com.ticketflow.venue.VenueRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminController {
    private final EventRepository eventRepository;
    private final VenueRepository venueRepository;
    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final VenueRepository.EventSeatRepository eventSeatRepository;
    private final AdminAuditLogRepository auditLogRepository;
    private final AdminAuditService auditService;
    private final EventService eventService;
    private final SeatUpdatePublisher seatUpdatePublisher;
    private final StringRedisTemplate appRedisTemplate;

    public AdminController(
        EventRepository eventRepository,
        VenueRepository venueRepository,
        UserRepository userRepository,
        BookingRepository bookingRepository,
        VenueRepository.EventSeatRepository eventSeatRepository,
        AdminAuditLogRepository auditLogRepository,
        AdminAuditService auditService,
        EventService eventService,
        SeatUpdatePublisher seatUpdatePublisher,
        @Qualifier("appRedisTemplate") StringRedisTemplate appRedisTemplate
    ) {
        this.eventRepository = eventRepository;
        this.venueRepository = venueRepository;
        this.userRepository = userRepository;
        this.bookingRepository = bookingRepository;
        this.eventSeatRepository = eventSeatRepository;
        this.auditLogRepository = auditLogRepository;
        this.auditService = auditService;
        this.eventService = eventService;
        this.seatUpdatePublisher = seatUpdatePublisher;
        this.appRedisTemplate = appRedisTemplate;
    }

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard() {
        long totalEvents = eventRepository.count();
        long publishedEvents = eventRepository.countByStatusAndArchivedAtIsNull("PUBLISHED");
        long customers = userRepository.countByRole("CUSTOMER");
        List<BookingEntity> bookings = bookingRepository.findAll();
        long confirmedBookings = bookings.stream().filter(b -> "CONFIRMED".equals(b.getStatus())).count();
        BigDecimal grossValue = bookings.stream()
            .filter(b -> "CONFIRMED".equals(b.getStatus()))
            .map(BookingEntity::getTotalAmount)
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        int activeHolds = scanKeys("tf:hold:*", 500).size();

        return Map.of(
            "totalEvents", totalEvents,
            "publishedEvents", publishedEvents,
            "customers", customers,
            "confirmedBookings", confirmedBookings,
            "grossValue", grossValue,
            "activeHolds", activeHolds,
            "apiHealth", "HEALTHY",
            "auditLogs", auditLogRepository.findTop50ByOrderByCreatedAtDesc()
        );
    }

    @DeleteMapping("/events/{eventId}")
    @Transactional
    public Map<String, String> archiveOrBlockDelete(
        @PathVariable UUID eventId,
        Authentication auth,
        HttpServletRequest req
    ) {
        EventEntity event = eventRepository.findById(eventId)
            .orElseThrow(() -> new ResourceNotFoundException("Event not found"));
        if (bookingRepository.existsByEventIdAndStatus(eventId, "CONFIRMED")) {
            // Never destructively delete an event with confirmed bookings; archive safely
            event.setArchivedAt(Instant.now());
            event.setUpdatedAt(Instant.now());
            eventRepository.save(event);
            eventService.invalidateEventCache(eventId);
            auditService.log((UUID) auth.getPrincipal(), "ARCHIVE_EVENT", "EVENT", eventId.toString(),
                Map.of("reason", "Confirmed bookings exist; archived instead of deleting"), req.getRemoteAddr());
            return Map.of("status", "ARCHIVED");
        }
        event.setArchivedAt(Instant.now());
        event.setUpdatedAt(Instant.now());
        eventRepository.save(event);
        eventService.invalidateEventCache(eventId);
        return Map.of("status", "ARCHIVED");
    }

    @PostMapping("/events/{eventId}/seats/{seatId}/availability")
    @Transactional
    public Map<String, String> toggleSeatAvailability(
        @PathVariable UUID eventId,
        @PathVariable UUID seatId,
        @RequestBody Map<String, String> body,
        Authentication auth,
        HttpServletRequest req
    ) {
        String targetStatus = body.getOrDefault("status", "UNAVAILABLE");
        EventSeatEntity es = eventSeatRepository.findForUpdate(eventId, seatId)
            .orElseThrow(() -> new ResourceNotFoundException("Event seat not found"));
        if ("SOLD".equals(es.getStatus())) {
            throw new ConflictException("SEAT_SOLD", "Cannot alter availability of a sold seat");
        }
        if (!List.of("AVAILABLE", "UNAVAILABLE").contains(targetStatus)) {
            throw new IllegalArgumentException("Status must be AVAILABLE or UNAVAILABLE");
        }
        es.setStatus(targetStatus);
        eventSeatRepository.save(es);
        seatUpdatePublisher.publishSeatUpdate(eventId, seatId, targetStatus, null);
        auditService.log((UUID) auth.getPrincipal(), "SET_SEAT_AVAILABILITY", "EVENT_SEAT", es.getId().toString(),
            Map.of("status", targetStatus), req.getRemoteAddr());
        return Map.of("status", targetStatus);
    }

    @GetMapping("/venues")
    public List<VenueEntity> listVenues() {
        return venueRepository.findByArchivedAtIsNullOrderByNameAsc();
    }

    @GetMapping("/redis/overview")
    public Map<String, Object> redisOverview(@RequestParam(defaultValue = "tf:") String prefix) {
        Properties info = appRedisTemplate.execute((RedisConnection conn) -> conn.serverCommands().info());
        List<Map<String, Object>> keys = scanKeys(prefix + "*", 100);
        return Map.of(
            "connected", info != null,
            "version", info != null ? info.getProperty("redis_version", "7.x") : "unknown",
            "uptimeSeconds", info != null ? info.getProperty("uptime_in_seconds", "0") : "0",
            "usedMemory", info != null ? info.getProperty("used_memory", "0") : "0",
            "maxMemory", info != null ? info.getProperty("maxmemory", "0") : "0",
            "hits", info != null ? info.getProperty("keyspace_hits", "0") : "0",
            "misses", info != null ? info.getProperty("keyspace_misses", "0") : "0",
            "evictedKeys", info != null ? info.getProperty("evicted_keys", "0") : "0",
            "expiredKeys", info != null ? info.getProperty("expired_keys", "0") : "0",
            "connectedClients", info != null ? info.getProperty("connected_clients", "0") : "0",
            "keys", keys
        );
    }

    private List<Map<String, Object>> scanKeys(String pattern, int limit) {
        List<Map<String, Object>> results = new ArrayList<>();
        try {
            appRedisTemplate.execute((RedisConnection conn) -> {
                ScanOptions opts = ScanOptions.scanOptions().match(pattern).count(limit).build();
                try (Cursor<byte[]> cursor = conn.keyCommands().scan(opts)) {
                    while (cursor.hasNext() && results.size() < limit) {
                        String key = new String(cursor.next(), StandardCharsets.UTF_8);
                        Long ttl = appRedisTemplate.getExpire(key);
                        results.add(Map.of(
                            "key", key,
                            "ttlSeconds", ttl != null ? ttl : -1L,
                            "preview", key.startsWith("tf:hold:") ? "<redacted-hold-owner>" : "<sanitized>"
                        ));
                    }
                }
                return null;
            });
        } catch (Exception ignored) {}
        return results;
    }
}
