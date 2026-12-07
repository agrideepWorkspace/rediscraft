package com.ticketflow.event;

import java.util.List;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class EventController {
    private final EventService eventService;

    public EventController(EventService eventService) {
        this.eventService = eventService;
    }

    @GetMapping("/categories")
    public List<EventDtos.CategoryDto> listCategories() {
        return eventService.listCategories();
    }

    @GetMapping("/events")
    public List<EventDtos.EventSummaryDto> listEvents(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String category,
        @RequestParam(required = false) String city,
        @RequestParam(defaultValue = "soonest") String sort
    ) {
        return eventService.searchEvents(q, category, city, sort);
    }

    @GetMapping("/events/{slug}")
    public EventDtos.EventDetailDto getEvent(@PathVariable String slug) {
        return eventService.getEventBySlug(slug);
    }

    @GetMapping("/events/{id}/seats")
    public EventDtos.EventSeatsResponse getEventSeats(@PathVariable UUID id, Authentication authentication) {
        UUID currentUserId = authentication != null && authentication.getPrincipal() instanceof UUID uid ? uid : null;
        return eventService.getEventSeats(id, currentUserId);
    }
}
