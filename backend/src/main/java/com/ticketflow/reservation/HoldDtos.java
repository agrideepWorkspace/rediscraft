package com.ticketflow.reservation;

import jakarta.validation.constraints.NotBlank;
import java.time.Instant;
import java.util.UUID;

public final class HoldDtos {
    private HoldDtos() {}

    public record CreateHoldRequest(
        @NotBlank String idempotencyKey
    ) {}

    public record HoldResponse(
        UUID holdId,
        UUID eventId,
        UUID seatId,
        Instant expiresAt,
        long ttlSeconds,
        String status
    ) {}
}
