package com.ticketflow.booking;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class BookingDtos {
    private BookingDtos() {}

    public record ConfirmBookingRequest(
        @NotBlank String idempotencyKey,
        String paymentMethod
    ) {}

    public record BookingItemDto(
        UUID eventSeatId,
        String seatLabel,
        BigDecimal unitPrice
    ) {}

    public record BookingResponse(
        UUID id,
        String bookingRef,
        UUID eventId,
        String eventTitle,
        String eventSlug,
        String venueName,
        String city,
        Instant eventStartsAt,
        String status,
        BigDecimal totalAmount,
        String currency,
        Instant createdAt,
        List<BookingItemDto> items
    ) {}
}
