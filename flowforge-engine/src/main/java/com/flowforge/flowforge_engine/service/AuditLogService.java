package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.model.AuditLog;
import com.flowforge.flowforge_engine.repository.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    @Transactional(propagation = Propagation.REQUIRED)
    public void record(String entityType, String entityId, String action, String actor, String reason, String detailsJson) {
        AuditLog auditLog = AuditLog.builder()
                .entityType(entityType)
                .entityId(entityId)
                .action(action)
                .actor(actor != null ? actor : "SYSTEM")
                .reason(reason)
                .detailsJson(detailsJson)
                .build();

        auditLogRepository.save(auditLog);
        log.info("AuditLog recorded: [{} | {}] action={} actor={}", entityType, entityId, action, auditLog.getActor());
    }

    @Transactional(readOnly = true)
    public List<AuditLog> getAllLogs() {
        return auditLogRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional(readOnly = true)
    public List<AuditLog> getLogsForEntity(String entityType, String entityId) {
        return auditLogRepository.findByEntityTypeAndEntityIdOrderByCreatedAtAsc(entityType, entityId);
    }
}