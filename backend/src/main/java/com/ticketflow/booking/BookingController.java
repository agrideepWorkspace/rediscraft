package com.ticketflow.booking;

import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class BookingController {
    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/holds/{holdId}/confirm")
    public ResponseEntity<BookingDtos.BookingResponse> confirmBooking(
        @PathVariable UUID holdId,
        @Valid @RequestBody BookingDtos.ConfirmBookingRequest request,
        Authentication authentication
    ) {
        UUID userId = (UUID) authentication.getPrincipal();
        return ResponseEntity.status(HttpStatus.CREATED)
            .body(bookingService.confirmBooking(holdId, userId, request));
    }

    @GetMapping("/bookings/me")
    public List<BookingDtos.BookingResponse> myBookings(Authentication authentication) {
        UUID userId = (UUID) authentication.getPrincipal();
        return bookingService.getUserBookings(userId);
    }

    @GetMapping("/bookings/{ref}")
    public BookingDtos.BookingResponse bookingByRef(@PathVariable String ref, Authentication authentication) {
        UUID userId = (UUID) authentication.getPrincipal();
        boolean isAdmin = authentication.getAuthorities().stream()
            .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        return bookingService.getBookingByRef(ref, userId, isAdmin);
    }
}
