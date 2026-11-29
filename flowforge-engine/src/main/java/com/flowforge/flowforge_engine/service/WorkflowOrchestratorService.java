package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.WorkflowRule;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import com.flowforge.flowforge_engine.model.enums.RuleActionType;
import com.flowforge.flowforge_engine.model.enums.WorkflowState;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import com.flowforge.flowforge_engine.repository.WorkflowInstanceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkflowOrchestratorService {

    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final ApprovalTaskRepository approvalTaskRepository;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    @Transactional
    public WorkflowInstance triggerWorkflow(EventRecord eventRecord, WorkflowRule rule, String normalizedPayloadJson) {
        String workflowCode = "WF-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        WorkflowInstance instance = WorkflowInstance.builder()
                .workflowCode(workflowCode)
                .eventId(eventRecord.getEventId())
                .rule(rule)
                .currentState(WorkflowState.RUNNING)
                .contextJson(normalizedPayloadJson)
                .startedAt(LocalDateTime.now())
                .build();

        instance = workflowInstanceRepository.save(instance);

        auditLogService.record(
                "WORKFLOW_INSTANCE",
                workflowCode,
                "WORKFLOW_STARTED",
                "SYSTEM",
                "Kural tetiklendi: " + rule.getName(),
                normalizedPayloadJson
        );

        if (rule.getActionType() == RuleActionType.REQUIRE_APPROVAL) {
            transitionToApproval(instance, rule, eventRecord);
        } else {
            completeAutomatically(instance, rule);
        }

        return instance;
    }

    private void transitionToApproval(WorkflowInstance instance, WorkflowRule rule, EventRecord eventRecord) {
        String assignedRole = "ROLE_ADMIN";
        String taskTitle = rule.getName() + " - Yönetici Onayı";

        try {
            if (rule.getActionConfigJson() != null) {
                JsonNode configNode = objectMapper.readTree(rule.getActionConfigJson());
                if (configNode.has("assignedRole")) {
                    assignedRole = configNode.get("assignedRole").asText();
                }
                if (configNode.has("taskTitle")) {
                    taskTitle = configNode.get("taskTitle").asText();
                }
            }
        } catch (Exception e) {
            log.warn("Orchestrator: Could not parse actionConfigJson for rule id={}, using defaults.", rule.getId());
        }

        instance.setCurrentState(WorkflowState.WAITING_FOR_APPROVAL);
        workflowInstanceRepository.save(instance);

        String taskCode = "TSK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        ApprovalTask task = ApprovalTask.builder()
                .taskCode(taskCode)
                .workflowInstance(instance)
                .title(taskTitle)
                .description("Olay ID: " + eventRecord.getEventId() + " (" + eventRecord.getEventType() + ") için yönetici onayı bekleniyor.")
                .assignedRole(assignedRole)
                .status(ApprovalStatus.PENDING)
                .build();

        approvalTaskRepository.save(task);

        auditLogService.record(
                "APPROVAL_TASK",
                taskCode,
                "TASK_CREATED",
                "SYSTEM",
                "İş akışı WAITING_FOR_APPROVAL durumuna alındı ve onay görevi atandı (" + assignedRole + ").",
                instance.getContextJson()
        );

        log.info("Orchestrator [WAITING_FOR_APPROVAL]: Workflow {} paused and created task {} for role {}",
                instance.getWorkflowCode(), taskCode, assignedRole);
    }

    private void completeAutomatically(WorkflowInstance instance, WorkflowRule rule) {
        instance.setCurrentState(WorkflowState.COMPLETED);
        instance.setCompletedAt(LocalDateTime.now());
        workflowInstanceRepository.save(instance);

        auditLogService.record(
                "WORKFLOW_INSTANCE",
                instance.getWorkflowCode(),
                "WORKFLOW_COMPLETED",
                "SYSTEM",
                "Otomatik aksiyon kuralı başarıyla yürütüldü: " + rule.getName(),
                instance.getContextJson()
        );

        log.info("Orchestrator [COMPLETED]: Workflow {} auto-completed for rule '{}'",
                instance.getWorkflowCode(), rule.getName());
    }
}