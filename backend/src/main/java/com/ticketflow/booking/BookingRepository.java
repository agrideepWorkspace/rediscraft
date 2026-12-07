package com.ticketflow.booking;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BookingRepository extends JpaRepository<BookingEntity, UUID> {
    Optional<BookingEntity> findByBookingRef(String bookingRef);
    Optional<BookingEntity> findByIdempotencyKey(String idempotencyKey);
    List<BookingEntity> findByUserIdOrderByCreatedAtDesc(UUID userId);
    boolean existsByEventIdAndStatus(UUID eventId, String status);

    interface BookingItemRepository extends JpaRepository<BookingItemEntity, UUID> {
        List<BookingItemEntity> findByBookingId(UUID bookingId);
    }
}
