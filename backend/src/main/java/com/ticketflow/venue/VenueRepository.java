package com.ticketflow.venue;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VenueRepository extends JpaRepository<VenueEntity, UUID> {
    List<VenueEntity> findByArchivedAtIsNullOrderByNameAsc();

    interface VenueSectionRepository extends JpaRepository<VenueSectionEntity, UUID> {
        List<VenueSectionEntity> findByVenueIdOrderBySortOrderAsc(UUID venueId);
    }

    interface SeatRepository extends JpaRepository<SeatEntity, UUID> {
        List<SeatEntity> findBySectionIdIn(List<UUID> sectionIds);
    }

    interface EventSeatRepository extends JpaRepository<EventSeatEntity, UUID> {
        List<EventSeatEntity> findByEventId(UUID eventId);

        Optional<EventSeatEntity> findByEventIdAndSeatId(UUID eventId, UUID seatId);

        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("SELECT es FROM EventSeatEntity es WHERE es.eventId = :eventId AND es.seatId = :seatId")
        Optional<EventSeatEntity> findForUpdate(@Param("eventId") UUID eventId, @Param("seatId") UUID seatId);
    }
}
