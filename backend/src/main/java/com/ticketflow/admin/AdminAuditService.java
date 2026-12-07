package com.ticketflow.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class AdminAuditService {
    private final AdminAuditLogRepository repository;
    private final ObjectMapper objectMapper;

    public AdminAuditService(AdminAuditLogRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    public void log(UUID adminUserId, String action, String targetType, String targetId, Map<String, Object> details, String ip) {
        AdminAuditLogEntity entry = new AdminAuditLogEntity();
        entry.setId(UUID.randomUUID());
        entry.setAdminUserId(adminUserId);
        entry.setAction(action);
        entry.setTargetType(targetType);
        entry.setTargetId(targetId);
        entry.setIpAddress(ip);
        entry.setCreatedAt(Instant.now());
        try {
            entry.setMetadata(objectMapper.writeValueAsString(details != null ? details : Map.of()));
        } catch (Exception ex) {
            entry.setMetadata("{}");
        }
        repository.save(entry);
    }
}
