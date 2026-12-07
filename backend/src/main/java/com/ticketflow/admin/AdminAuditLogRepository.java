package com.ticketflow.admin;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminAuditLogRepository extends JpaRepository<AdminAuditLogEntity, UUID> {
    List<AdminAuditLogEntity> findTop50ByOrderByCreatedAtDesc();
}
