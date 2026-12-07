package com.ticketflow.event;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class EventDtos {
    private EventDtos() {}

    public record CategoryDto(UUID id, String name, String slug) {}

    public record EventSummaryDto(
        UUID id,
        String title,
        String slug,
        String categoryName,
        String categorySlug,
        String venueName,
        String city,
        String timezone,
        Instant startsAt,
        Instant endsAt,
        String status,
        String heroImageUrl,
        BigDecimal startingPrice,
        String currency,
        int availableSeats,
        int totalSeats
    ) {}

    public record EventDetailDto(
        UUID id,
        String title,
        String slug,
        String description,
        String accessNotes,
        String categoryName,
        String categorySlug,
        UUID venueId,
        String venueName,
        String city,
        String address,
        String timezone,
        Instant startsAt,
        Instant endsAt,
        String status,
        String heroImageUrl,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        String currency,
        int availableSeats,
        int totalSeats
    ) {}

    public record SeatDto(
        UUID seatId,
        UUID eventSeatId,
        UUID sectionId,
        String sectionName,
        String rowLabel,
        String seatNumber,
        String seatType,
        BigDecimal price,
        String currency,
        String status,
        Instant holdExpiresAt,
        boolean heldByMe
    ) {}

    public record EventSeatsResponse(
        UUID eventId,
        List<SeatDto> seats
    ) {}
}
