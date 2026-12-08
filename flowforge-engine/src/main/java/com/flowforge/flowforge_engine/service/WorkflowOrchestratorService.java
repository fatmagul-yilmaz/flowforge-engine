package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.WorkflowRule;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import com.flowforge.flowforge_engine.model.enums.RuleActionType;
import com.flowforge.flowforge_engine.model.enums.WorkflowState;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import com.flowforge.flowforge_engine.repository.UserRepository;
import com.flowforge.flowforge_engine.repository.WorkflowInstanceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkflowOrchestratorService {

    private final UserRepository userRepository;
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
        String taskTitle = rule.getName();
        String requestedBy = null;
        String customReason = "";
        int slaMinutes = 30;
        List<String> chainRoles = new ArrayList<>();

        try {
            if (rule.getActionConfigJson() != null) {
                JsonNode configNode = objectMapper.readTree(rule.getActionConfigJson());
                if (configNode.has("assignedRole")) {
                    assignedRole = configNode.get("assignedRole").asText();
                }
                if (configNode.has("taskTitle")) {
                    taskTitle = configNode.get("taskTitle").asText();
                }
                if (configNode.has("slaMinutes")) {
                    slaMinutes = configNode.get("slaMinutes").asInt(30);
                }
                if (configNode.has("approvalChain") && configNode.get("approvalChain").isArray()) {
                    for (JsonNode roleNode : configNode.get("approvalChain")) {
                        chainRoles.add(roleNode.asText());
                    }
                }
            }
            if (instance.getContextJson() != null) {
                JsonNode ctxNode = objectMapper.readTree(instance.getContextJson());
                if (ctxNode.has("requestedBy")) {
                    requestedBy = ctxNode.get("requestedBy").asText();
                }
                if (ctxNode.has("reason")) {
                    customReason = ctxNode.get("reason").asText();
                }
            }
        } catch (Exception e) {
            log.warn("Orchestrator: Could not parse JSON config/context for rule id={}", rule.getId());
        }

        if (chainRoles.isEmpty()) {
            chainRoles.add(assignedRole);
        }

        String originalFirstRole = chainRoles.get(0);
        String resolvedFirstRole = resolveEscalatedRole(requestedBy, originalFirstRole);
        boolean wasEscalated = !resolvedFirstRole.equals(originalFirstRole);

        if (wasEscalated) {
            chainRoles = List.of("ROLE_ADMIN");
        }

        String firstRole = chainRoles.get(0);
        int totalSteps = chainRoles.size();
        String chainStepsJson = buildInitialChainStepsJson(chainRoles);

        instance.setCurrentState(WorkflowState.WAITING_FOR_APPROVAL);
        workflowInstanceRepository.save(instance);

        String requesterInfo = requestedBy != null ? "Talep Eden: " + requestedBy + " | " : "";
        String desc = requesterInfo + (customReason.isBlank()
                ? "Olay ID: " + eventRecord.getEventId() + " (" + eventRecord.getEventType() + ") için onay bekleniyor."
                : customReason);

        String taskCode = "TSK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        ApprovalTask task = ApprovalTask.builder()
                .taskCode(taskCode)
                .workflowInstance(instance)
                .title(taskTitle)
                .description(desc)
                .assignedRole(firstRole)
                .requestedBy(requestedBy)
                .status(ApprovalStatus.PENDING)
                .stepNumber(1)
                .totalSteps(totalSteps)
                .chainStepsJson(chainStepsJson)
                .slaDeadline(LocalDateTime.now().plusMinutes(slaMinutes))
                .escalated(false)
                .slaBreached(false)
                .build();

        approvalTaskRepository.save(task);

        String stepNote = totalSteps > 1 ? " [Adım 1/" + totalSteps + "]" : "";
        String escalationNote = wasEscalated
                ? " (Maker-Checker gereği talep sahibi kendi birimiyle aynı rolde olduğu için otomatik Müdüre yükseltildi)"
                : "";

        auditLogService.record(
                "APPROVAL_TASK",
                taskCode,
                "TASK_CREATED",
                requestedBy != null ? requestedBy : "SYSTEM",
                "Onay görevi oluşturuldu ve ilgili birime atandı (" + firstRole + ")" + stepNote + escalationNote,
                instance.getContextJson()
        );

        log.info("Orchestrator [WAITING_FOR_APPROVAL]: Workflow {} created task {} for role {} (step 1/{})",
                instance.getWorkflowCode(), taskCode, firstRole, totalSteps);
    }

    private String resolveEscalatedRole(String requestedBy, String targetRole) {
        if (requestedBy == null || requestedBy.isBlank() || "ROLE_ADMIN".equals(targetRole)) {
            return targetRole;
        }

        return userRepository.findByUsername(requestedBy)
                .map(user -> {
                    boolean hasSameRole = user.getRoles().stream()
                            .anyMatch(role -> role.getName().equals(targetRole)
                                    || ("ROLE_FINANCE".equals(targetRole) && "ROLE_ACCOUNTANT".equals(role.getName()))
                                    || ("ROLE_ACCOUNTANT".equals(targetRole) && "ROLE_FINANCE".equals(role.getName())));

                    if (hasSameRole) {
                        log.info("Maker-Checker Escalation: Talep sahibi ({}) hedef birim ({}) ile aynı rolde olduğu için görev ROLE_ADMIN onayına yönlendirildi.",
                                requestedBy, targetRole);
                        return "ROLE_ADMIN";
                    }
                    return targetRole;
                })
                .orElse(targetRole);
    }

    private String buildInitialChainStepsJson(List<String> chainRoles) {
        try {
            ArrayNode arrayNode = objectMapper.createArrayNode();
            for (int i = 0; i < chainRoles.size(); i++) {
                ObjectNode stepObj = objectMapper.createObjectNode();
                stepObj.put("step", i + 1);
                stepObj.put("role", chainRoles.get(i));
                stepObj.put("status", i == 0 ? "PENDING" : "WAITING");
                arrayNode.add(stepObj);
            }
            return objectMapper.writeValueAsString(arrayNode);
        } catch (Exception e) {
            return "[]";
        }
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
    }
}