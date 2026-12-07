package com.ticketflow.event;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventRepository extends JpaRepository<EventEntity, UUID> {
    Optional<EventEntity> findBySlugAndArchivedAtIsNull(String slug);
    List<EventEntity> findByArchivedAtIsNullOrderByStartsAtAsc();
    long countByStatusAndArchivedAtIsNull(String status);

    interface CategoryRepository extends JpaRepository<CategoryEntity, UUID> {
        List<CategoryEntity> findByActiveTrueOrderByNameAsc();
    }
}
