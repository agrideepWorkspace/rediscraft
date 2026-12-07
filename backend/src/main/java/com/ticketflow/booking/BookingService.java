package com.ticketflow.booking;

import com.ticketflow.common.ConflictException;
import com.ticketflow.common.ForbiddenException;
import com.ticketflow.common.ResourceNotFoundException;
import com.ticketflow.event.EventEntity;
import com.ticketflow.event.EventRepository;
import com.ticketflow.realtime.SeatUpdatePublisher;
import com.ticketflow.reservation.HoldDtos;
import com.ticketflow.reservation.HoldService;
import com.ticketflow.venue.EventSeatEntity;
import com.ticketflow.venue.SeatEntity;
import com.ticketflow.venue.VenueEntity;
import com.ticketflow.venue.VenueRepository;
import com.ticketflow.venue.VenueSectionEntity;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {
    private static final String REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private final SecureRandom random = new SecureRandom();

    private final HoldService holdService;
    private final BookingRepository bookingRepository;
    private final BookingRepository.BookingItemRepository bookingItemRepository;
    private final EventRepository eventRepository;
    private final VenueRepository venueRepository;
    private final VenueRepository.VenueSectionRepository sectionRepository;
    private final VenueRepository.SeatRepository seatRepository;
    private final VenueRepository.EventSeatRepository eventSeatRepository;
    private final SeatUpdatePublisher seatUpdatePublisher;

    public BookingService(
        HoldService holdService,
        BookingRepository bookingRepository,
        BookingRepository.BookingItemRepository bookingItemRepository,
        EventRepository eventRepository,
        VenueRepository venueRepository,
        VenueRepository.VenueSectionRepository sectionRepository,
        VenueRepository.SeatRepository seatRepository,
        VenueRepository.EventSeatRepository eventSeatRepository,
        SeatUpdatePublisher seatUpdatePublisher
    ) {
        this.holdService = holdService;
        this.bookingRepository = bookingRepository;
        this.bookingItemRepository = bookingItemRepository;
        this.eventRepository = eventRepository;
        this.venueRepository = venueRepository;
        this.sectionRepository = sectionRepository;
        this.seatRepository = seatRepository;
        this.eventSeatRepository = eventSeatRepository;
        this.seatUpdatePublisher = seatUpdatePublisher;
    }

    @Transactional
    public BookingDtos.BookingResponse confirmBooking(UUID holdId, UUID userId, BookingDtos.ConfirmBookingRequest req) {
        Optional<BookingEntity> existing = bookingRepository.findByIdempotencyKey(req.idempotencyKey());
        if (existing.isPresent()) {
            BookingEntity b = existing.get();
            if (!b.getUserId().equals(userId)) {
                throw new ForbiddenException("Idempotency key belongs to another user");
            }
            return toResponse(b);
        }

        HoldDtos.HoldResponse hold = holdService.getHold(holdId, userId);
        holdService.verifyHoldOwnership(holdId, hold.eventId(), hold.seatId(), userId);

        // Lock event_seats row in PostgreSQL (SELECT ... FOR UPDATE)
        EventSeatEntity eventSeat = eventSeatRepository.findForUpdate(hold.eventId(), hold.seatId())
            .orElseThrow(() -> new ResourceNotFoundException("Event seat not found"));

        if (!"AVAILABLE".equals(eventSeat.getStatus())) {
            throw new ConflictException("SEAT_SOLD", "Seat is no longer available for confirmation");
        }

        SeatEntity seat = seatRepository.findById(hold.seatId())
            .orElseThrow(() -> new ResourceNotFoundException("Seat definition missing"));
        VenueSectionEntity section = sectionRepository.findById(seat.getSectionId())
            .orElseThrow(() -> new ResourceNotFoundException("Section missing"));
        BigDecimal unitPrice = eventSeat.getPriceOverride() != null ? eventSeat.getPriceOverride() : seat.getPrice();

        Instant now = Instant.now();
        BookingEntity booking = new BookingEntity();
        booking.setId(UUID.randomUUID());
        booking.setBookingRef(generateRef());
        booking.setUserId(userId);
        booking.setEventId(hold.eventId());
        booking.setStatus("CONFIRMED");
        booking.setTotalAmount(unitPrice);
        booking.setCurrency(seat.getCurrency());
        booking.setIdempotencyKey(req.idempotencyKey());
        booking.setCreatedAt(now);
        booking.setUpdatedAt(now);
        bookingRepository.save(booking);

        BookingItemEntity item = new BookingItemEntity();
        item.setId(UUID.randomUUID());
        item.setBookingId(booking.getId());
        item.setEventSeatId(eventSeat.getId());
        item.setSeatLabelSnapshot(section.getName() + " · Row " + seat.getRowLabel() + " · Seat " + seat.getSeatNumber());
        item.setUnitPrice(unitPrice);
        item.setActive(true);
        bookingItemRepository.save(item);

        eventSeat.setStatus("SOLD");
        eventSeatRepository.save(eventSeat);

        // Delete Redis hold and broadcast sold state only after transaction persistence succeeds
        holdService.deleteHoldAfterBooking(holdId, hold.eventId(), hold.seatId());
        seatUpdatePublisher.publishSeatUpdate(hold.eventId(), hold.seatId(), "SOLD", null);

        return toResponse(booking);
    }

    public List<BookingDtos.BookingResponse> getUserBookings(UUID userId) {
        return bookingRepository.findByUserIdOrderByCreatedAtDesc(userId).stream()
            .map(this::toResponse)
            .toList();
    }

    public BookingDtos.BookingResponse getBookingByRef(String ref, UUID requesterId, boolean isAdmin) {
        BookingEntity booking = bookingRepository.findByBookingRef(ref)
            .orElseThrow(() -> new ResourceNotFoundException("Booking not found"));
        if (!isAdmin && !booking.getUserId().equals(requesterId)) {
            throw new ForbiddenException("Cannot access another user's booking");
        }
        return toResponse(booking);
    }

    private BookingDtos.BookingResponse toResponse(BookingEntity booking) {
        EventEntity event = eventRepository.findById(booking.getEventId()).orElse(null);
        VenueEntity venue = event != null ? venueRepository.findById(event.getVenueId()).orElse(null) : null;
        List<BookingDtos.BookingItemDto> items = bookingItemRepository.findByBookingId(booking.getId()).stream()
            .map(i -> new BookingDtos.BookingItemDto(i.getEventSeatId(), i.getSeatLabelSnapshot(), i.getUnitPrice()))
            .toList();
        return new BookingDtos.BookingResponse(
            booking.getId(),
            booking.getBookingRef(),
            booking.getEventId(),
            event != null ? event.getTitle() : "Event",
            event != null ? event.getSlug() : "",
            venue != null ? venue.getName() : "Venue",
            venue != null ? venue.getCity() : "",
            event != null ? event.getStartsAt() : booking.getCreatedAt(),
            booking.getStatus(),
            booking.getTotalAmount(),
            booking.getCurrency(),
            booking.getCreatedAt(),
            items
        );
    }

    private String generateRef() {
        StringBuilder sb = new StringBuilder("TF-");
        for (int i = 0; i < 8; i++) {
            sb.append(REF_ALPHABET.charAt(random.nextInt(REF_ALPHABET.length())));
        }
        return sb.toString();
    }
}
