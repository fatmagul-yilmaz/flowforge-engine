package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class SlaMonitorScheduler {

    private final ApprovalTaskRepository approvalTaskRepository;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    @Scheduled(fixedDelay = 15000)
    @Transactional
    public void checkAndEscalateExpiredTasks() {
        List<ApprovalTask> expiredTasks = approvalTaskRepository.findExpiredTasks(
                ApprovalStatus.PENDING,
                LocalDateTime.now()
        );

        for (ApprovalTask task : expiredTasks) {
            processExpiredTask(task);
        }
    }

    @Transactional
    public ApprovalTask simulateSlaTimeout(String taskCode) {
        ApprovalTask task = approvalTaskRepository.findByTaskCode(taskCode)
                .orElseThrow(() -> new IllegalArgumentException("Görev bulunamadı: " + taskCode));

        if (task.getStatus() != ApprovalStatus.PENDING) {
            throw new IllegalStateException("Yalnızca bekleyen (PENDING) görevler için SLA zaman aşımı simüle edilebilir.");
        }

        task.setSlaDeadline(LocalDateTime.now().minusMinutes(1));
        processExpiredTask(task);
        return approvalTaskRepository.save(task);
    }

    private void processExpiredTask(ApprovalTask task) {
        String previousRole = task.getAssignedRole();

        if (!"ROLE_ADMIN".equals(previousRole)) {
            task.setAssignedRole("ROLE_ADMIN");
            task.setEscalated(true);
            task.setSlaBreached(true);
            task.setSlaDeadline(LocalDateTime.now().plusMinutes(30));
            task.setChainStepsJson(updateActiveChainStepToAdmin(task.getChainStepsJson(), task.getStepNumber()));

            approvalTaskRepository.save(task);

            auditLogService.record(
                    "APPROVAL_TASK",
                    task.getTaskCode(),
                    "SLA_ESCALATED",
                    "SLA_MONITOR",
                    "SLA süresi dolduğu için görev " + previousRole + " biriminden otomatik olarak Müdür (ROLE_ADMIN) onayına yükseltildi.",
                    null
            );

            log.warn("SLA Escalation: Task {} expired in {} and was escalated to ROLE_ADMIN",
                    task.getTaskCode(), previousRole);
        } else if (!Boolean.TRUE.equals(task.getSlaBreached())) {
            task.setSlaBreached(true);
            approvalTaskRepository.save(task);

            auditLogService.record(
                    "APPROVAL_TASK",
                    task.getTaskCode(),
                    "SLA_BREACHED",
                    "SLA_MONITOR",
                    "Müdür (ROLE_ADMIN) kuyruğundaki görevin SLA hedef süresi aşıldı.",
                    null
            );

            log.warn("SLA Breached: Manager task {} exceeded SLA deadline", task.getTaskCode());
        }
    }

    private String updateActiveChainStepToAdmin(String chainStepsJson, Integer activeStep) {
        if (chainStepsJson == null || chainStepsJson.isBlank()) {
            return chainStepsJson;
        }
        try {
            JsonNode root = objectMapper.readTree(chainStepsJson);
            if (root.isArray()) {
                ArrayNode arrayNode = (ArrayNode) root;
                for (JsonNode node : arrayNode) {
                    if (node.isObject() && node.has("step") && node.get("step").asInt() == activeStep) {
                        ((ObjectNode) node).put("role", "ROLE_ADMIN");
                        ((ObjectNode) node).put("escalated", true);
                    }
                }
                return objectMapper.writeValueAsString(arrayNode);
            }
        } catch (Exception e) {
            log.warn("Could not update chainStepsJson during SLA escalation: {}", e.getMessage());
        }
        return chainStepsJson;
    }
}