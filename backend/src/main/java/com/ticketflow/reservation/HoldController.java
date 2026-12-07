package com.ticketflow.reservation;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HoldController {
    private final HoldService holdService;

    public HoldController(HoldService holdService) {
        this.holdService = holdService;
    }

    @PostMapping("/events/{eventId}/seats/{seatId}/holds")
    public ResponseEntity<HoldDtos.HoldResponse> acquireHold(
        @PathVariable UUID eventId,
        @PathVariable UUID seatId,
        @Valid @RequestBody HoldDtos.CreateHoldRequest request,
        Authentication authentication
    ) {
        UUID userId = (UUID) authentication.getPrincipal();
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(holdService.acquireHold(eventId, seatId, userId));
    }

    @GetMapping("/holds/{holdId}")
    public HoldDtos.HoldResponse getHold(@PathVariable UUID holdId, Authentication authentication) {
        UUID userId = (UUID) authentication.getPrincipal();
        return holdService.getHold(holdId, userId);
    }

    @DeleteMapping("/holds/{holdId}")
    public ResponseEntity<Void> releaseHold(@PathVariable UUID holdId, Authentication authentication) {
        UUID userId = (UUID) authentication.getPrincipal();
        holdService.releaseHold(holdId, userId);
        return ResponseEntity.noContent().build();
    }
}
