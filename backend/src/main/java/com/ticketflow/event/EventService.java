package com.ticketflow.event;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.ticketflow.common.ResourceNotFoundException;
import com.ticketflow.reservation.RedisKeyBuilder;
import com.ticketflow.venue.SeatEntity;
import com.ticketflow.venue.VenueEntity;
import com.ticketflow.venue.VenueRepository;
import com.ticketflow.venue.VenueSectionEntity;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class EventService {
    private final EventRepository eventRepository;
    private final EventRepository.CategoryRepository categoryRepository;
    private final VenueRepository venueRepository;
    private final VenueRepository.VenueSectionRepository sectionRepository;
    private final VenueRepository.SeatRepository seatRepository;
    private final VenueRepository.EventSeatRepository eventSeatRepository;
    private final StringRedisTemplate appRedisTemplate;
    private final ObjectMapper objectMapper;

    public EventService(
        EventRepository eventRepository,
        EventRepository.CategoryRepository categoryRepository,
        VenueRepository venueRepository,
        VenueRepository.VenueSectionRepository sectionRepository,
        VenueRepository.SeatRepository seatRepository,
        VenueRepository.EventSeatRepository eventSeatRepository,
        @Qualifier("appRedisTemplate") StringRedisTemplate appRedisTemplate,
        ObjectMapper objectMapper
    ) {
        this.eventRepository = eventRepository;
        this.categoryRepository = categoryRepository;
        this.venueRepository = venueRepository;
        this.sectionRepository = sectionRepository;
        this.seatRepository = seatRepository;
        this.eventSeatRepository = eventSeatRepository;
        this.appRedisTemplate = appRedisTemplate;
        this.objectMapper = objectMapper;
    }

    public List<EventDtos.CategoryDto> listCategories() {
        return categoryRepository.findByActiveTrueOrderByNameAsc().stream()
            .map(c -> new EventDtos.CategoryDto(c.getId(), c.getName(), c.getSlug()))
            .toList();
    }

    public List<EventDtos.EventSummaryDto> searchEvents(String q, String categorySlug, String city, String sort) {
        Map<UUID, CategoryEntity> categories = categoryRepository.findAll().stream()
            .collect(Collectors.toMap(CategoryEntity::getId, Function.identity()));
        Map<UUID, VenueEntity> venues = venueRepository.findAll().stream()
            .collect(Collectors.toMap(VenueEntity::getId, Function.identity()));

        List<EventDtos.EventSummaryDto> items = eventRepository.findByArchivedAtIsNullOrderByStartsAtAsc().stream()
            .filter(e -> "PUBLISHED".equals(e.getStatus()) || "COMPLETED".equals(e.getStatus()) || "CANCELLED".equals(e.getStatus()))
            .map(e -> toSummary(e, categories.get(e.getCategoryId()), venues.get(e.getVenueId())))
            .filter(dto -> q == null || q.isBlank()
                || dto.title().toLowerCase().contains(q.toLowerCase())
                || dto.venueName().toLowerCase().contains(q.toLowerCase())
                || dto.city().toLowerCase().contains(q.toLowerCase()))
            .filter(dto -> categorySlug == null || categorySlug.isBlank() || dto.categorySlug().equalsIgnoreCase(categorySlug))
            .filter(dto -> city == null || city.isBlank() || dto.city().equalsIgnoreCase(city))
            .toList();

        Comparator<EventDtos.EventSummaryDto> comparator = switch (sort == null ? "soonest" : sort) {
            case "price_asc" -> Comparator.comparing(EventDtos.EventSummaryDto::startingPrice);
            case "price_desc" -> Comparator.comparing(EventDtos.EventSummaryDto::startingPrice).reversed();
            case "newest" -> Comparator.comparing(EventDtos.EventSummaryDto::startsAt).reversed();
            default -> Comparator.comparing(EventDtos.EventSummaryDto::startsAt);
        };
        return items.stream().sorted(comparator).toList();
    }

    public EventDtos.EventDetailDto getEventBySlug(String slug) {
        EventEntity event = eventRepository.findBySlugAndArchivedAtIsNull(slug)
            .orElseThrow(() -> new ResourceNotFoundException("Event not found"));
        CategoryEntity category = categoryRepository.findById(event.getCategoryId())
            .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        VenueEntity venue = venueRepository.findById(event.getVenueId())
            .orElseThrow(() -> new ResourceNotFoundException("Venue not found"));

        var seats = loadSeats(event.getId(), venue.getId(), null);
        BigDecimal minPrice = seats.stream().map(EventDtos.SeatDto::price).min(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        BigDecimal maxPrice = seats.stream().map(EventDtos.SeatDto::price).max(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        int available = (int) seats.stream().filter(s -> "AVAILABLE".equals(s.status())).count();

        EventDtos.EventDetailDto detail = new EventDtos.EventDetailDto(
            event.getId(), event.getTitle(), event.getSlug(), event.getDescription(), event.getAccessNotes(),
            category.getName(), category.getSlug(), venue.getId(), venue.getName(), venue.getCity(),
            venue.getAddress(), venue.getTimezone(), event.getStartsAt(), event.getEndsAt(),
            event.getStatus(), event.getHeroImageUrl(), minPrice, maxPrice, "USD", available, seats.size()
        );

        try {
            appRedisTemplate.opsForValue().set(
                RedisKeyBuilder.eventCacheKey(event.getId()),
                objectMapper.writeValueAsString(detail),
                Duration.ofSeconds(120)
            );
        } catch (Exception ignored) {}

        return detail;
    }

    public EventDtos.EventSeatsResponse getEventSeats(UUID eventId, UUID currentUserId) {
        EventEntity event = eventRepository.findById(eventId)
            .filter(e -> e.getArchivedAt() == null)
            .orElseThrow(() -> new ResourceNotFoundException("Event not found"));
        return new EventDtos.EventSeatsResponse(eventId, loadSeats(event.getId(), event.getVenueId(), currentUserId));
    }

    public void invalidateEventCache(UUID eventId) {
        try {
            appRedisTemplate.delete(RedisKeyBuilder.eventCacheKey(eventId));
            appRedisTemplate.delete(RedisKeyBuilder.eventSeatsCacheKey(eventId));
        } catch (Exception ignored) {}
    }

    private List<EventDtos.SeatDto> loadSeats(UUID eventId, UUID venueId, UUID currentUserId) {
        List<VenueSectionEntity> sections = sectionRepository.findByVenueIdOrderBySortOrderAsc(venueId);
        Map<UUID, VenueSectionEntity> sectionMap = sections.stream()
            .collect(Collectors.toMap(VenueSectionEntity::getId, Function.identity()));
        List<SeatEntity> seats = seatRepository.findBySectionIdIn(sections.stream().map(VenueSectionEntity::getId).toList());
        Map<UUID, SeatEntity> seatMap = seats.stream().collect(Collectors.toMap(SeatEntity::getId, Function.identity()));

        return eventSeatRepository.findByEventId(eventId).stream()
            .map(es -> {
                SeatEntity seat = seatMap.get(es.getSeatId());
                VenueSectionEntity section = sectionMap.get(seat.getSectionId());
                String effectiveStatus = es.getStatus();
                Instant expiresAt = null;
                boolean heldByMe = false;

                if ("AVAILABLE".equals(es.getStatus())) {
                    String holdKey = RedisKeyBuilder.seatHoldKey(eventId, seat.getId());
                    String holdValue = null;
                    try {
                        holdValue = appRedisTemplate.opsForValue().get(holdKey);
                    } catch (Exception ignored) {}

                    if (holdValue != null) {
                        effectiveStatus = "HELD";
                        Long ttl = appRedisTemplate.getExpire(holdKey);
                        if (ttl != null && ttl > 0) {
                            expiresAt = Instant.now().plusSeconds(ttl);
                        }
                        if (currentUserId != null && holdValue.startsWith(currentUserId + "|")) {
                            heldByMe = true;
                        }
                    }
                }

                BigDecimal effectivePrice = es.getPriceOverride() != null ? es.getPriceOverride() : seat.getPrice();
                return new EventDtos.SeatDto(
                    seat.getId(), es.getId(), section.getId(), section.getName(),
                    seat.getRowLabel(), seat.getSeatNumber(), seat.getSeatType(),
                    effectivePrice, seat.getCurrency(), effectiveStatus, expiresAt, heldByMe
                );
            })
            .sorted(Comparator.comparing(EventDtos.SeatDto::sectionName)
                .thenComparing(EventDtos.SeatDto::rowLabel)
                .thenComparingInt(s -> Integer.parseInt(s.seatNumber())))
            .toList();
    }

    private EventDtos.EventSummaryDto toSummary(EventEntity event, CategoryEntity category, VenueEntity venue) {
        var seats = loadSeats(event.getId(), venue.getId(), null);
        BigDecimal minPrice = seats.stream().map(EventDtos.SeatDto::price).min(BigDecimal::compareTo).orElse(BigDecimal.ZERO);
        int available = (int) seats.stream().filter(s -> "AVAILABLE".equals(s.status())).count();
        return new EventDtos.EventSummaryDto(
            event.getId(), event.getTitle(), event.getSlug(),
            category.getName(), category.getSlug(), venue.getName(), venue.getCity(),
            venue.getTimezone(), event.getStartsAt(), event.getEndsAt(), event.getStatus(),
            event.getHeroImageUrl(), minPrice, "USD", available, seats.size()
        );
    }
}
