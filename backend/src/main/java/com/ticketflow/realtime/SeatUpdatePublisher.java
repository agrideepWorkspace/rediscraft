package com.ticketflow.realtime;

import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class SeatUpdatePublisher {
    private final SimpMessagingTemplate messagingTemplate;
    private final AtomicLong versionCounter = new AtomicLong(1);

    public SeatUpdatePublisher(SimpMessagingTemplate messagingTemplate) {
        this.messagingTemplate = messagingTemplate;
    }

    public void publishSeatUpdate(UUID eventId, UUID seatId, String status, Instant expiresAt) {
        SeatUpdatePayload payload = new SeatUpdatePayload(
            eventId,
            seatId,
            status,
            expiresAt,
            versionCounter.incrementAndGet()
        );
        messagingTemplate.convertAndSend("/topic/events/" + eventId + "/seats", payload);
    }

    // Never exposes hold-owner userId on public topics
    public record SeatUpdatePayload(
        UUID eventId,
        UUID seatId,
        String status,
        Instant expiresAt,
        long version
    ) {}
}
