package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.flowforge.flowforge_engine.exception.BadRequestException;
import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.Role;
import com.flowforge.flowforge_engine.model.User;
import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import com.flowforge.flowforge_engine.model.enums.WorkflowState;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import com.flowforge.flowforge_engine.repository.RoleRepository;
import com.flowforge.flowforge_engine.repository.UserRepository;
import com.flowforge.flowforge_engine.repository.WorkflowInstanceRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ApprovalService {

    private final ApprovalTaskRepository approvalTaskRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final AuditLogService auditLogService;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public List<ApprovalTask> getPendingTasks() {
        return approvalTaskRepository.findByStatusWithWorkflowOrderByCreatedAtDesc(ApprovalStatus.PENDING);
    }

    @Transactional(readOnly = true)
    public List<ApprovalTask> getAllTasks() {
        return approvalTaskRepository.findAllWithWorkflowOrderByCreatedAtDesc();
    }

    @Transactional
    public ApprovalTask decide(String taskCode, boolean approved, String decidedBy, Set<String> actorRoles, String reason) {
        ApprovalTask task = approvalTaskRepository.findByTaskCode(taskCode)
                .orElseThrow(() -> new EntityNotFoundException("Onay görevi bulunamadı: " + taskCode));

        if (task.getStatus() != ApprovalStatus.PENDING) {
            throw new BadRequestException("Bu görev zaten sonuçlandırılmış. Mevcut durum: " + task.getStatus());
        }

        // 1. Maker-Checker (Görevler Ayrılığı) Kontrolü: Kimse kendi talebini onaylayamaz!
        if (task.getRequestedBy() != null && task.getRequestedBy().equalsIgnoreCase(decidedBy)) {
            throw new BadRequestException("Görevler Ayrılığı (Maker-Checker) ilkesi gereği kendi oluşturduğunuz talebi onaylayamaz/reddedemezsiniz.");
        }

        // 2. Departman / Rol Yetki Kontrolü
        boolean isAdmin = actorRoles.contains("ROLE_ADMIN");
        boolean hasAssignedRole = actorRoles.contains(task.getAssignedRole());
        if (!isAdmin && !hasAssignedRole) {
            throw new BadRequestException("Bu görevi onaylama yetkiniz bulunmuyor. Sorumlu birim: " + task.getAssignedRole());
        }

        int currentStep = task.getStepNumber() != null ? task.getStepNumber() : 1;
        int totalSteps = task.getTotalSteps() != null ? task.getTotalSteps() : 1;
        boolean hasNextStep = approved && currentStep < totalSteps;

        String updatedChainJson = updateChainStepsJson(
                task.getChainStepsJson(),
                currentStep,
                approved ? "APPROVED" : "REJECTED",
                decidedBy,
                reason,
                hasNextStep
        );

        ApprovalStatus decisionStatus = approved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
        task.setStatus(decisionStatus);
        task.setDecisionBy(decidedBy);
        task.setDecisionReason(reason);
        task.setDecidedAt(LocalDateTime.now());
        task.setChainStepsJson(updatedChainJson);
        ApprovalTask savedTask = approvalTaskRepository.save(task);

        WorkflowInstance instance = task.getWorkflowInstance();
        String stepInfo = totalSteps > 1 ? " (Adım " + currentStep + "/" + totalSteps + ")" : "";

        auditLogService.record(
                "APPROVAL_TASK",
                taskCode,
                approved ? "TASK_APPROVED" : "TASK_REJECTED",
                decidedBy,
                reason + stepInfo,
                instance.getContextJson()
        );

        // 3. Eğer çok aşamalı zincirde sonraki adım varsa süreci kapatma, sonraki birime aktar!
        if (hasNextStep) {
            int nextStepNumber = currentStep + 1;
            String nextRole = extractRoleForStep(updatedChainJson, nextStepNumber);
            String nextTaskCode = "TSK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

            ApprovalTask nextTask = ApprovalTask.builder()
                    .taskCode(nextTaskCode)
                    .workflowInstance(instance)
                    .title(task.getTitle())
                    .description(task.getDescription())
                    .assignedRole(nextRole)
                    .requestedBy(task.getRequestedBy())
                    .status(ApprovalStatus.PENDING)
                    .stepNumber(nextStepNumber)
                    .totalSteps(totalSteps)
                    .chainStepsJson(updatedChainJson)
                    .slaDeadline(LocalDateTime.now().plusMinutes(30))
                    .escalated(false)
                    .slaBreached(false)
                    .build();

            approvalTaskRepository.save(nextTask);

            auditLogService.record(
                    "APPROVAL_TASK",
                    nextTaskCode,
                    "CHAIN_STEP_ADVANCED",
                    decidedBy,
                    "Adım " + currentStep + " (" + decidedBy + ") onaylandı; görev Adım " + nextStepNumber + "/" + totalSteps + " için " + nextRole + " birimine aktarıldı.",
                    instance.getContextJson()
            );

            log.info("ApprovalService [CHAIN ADVANCED]: Workflow {} moved from step {} to step {}/{} ({})",
                    instance.getWorkflowCode(), currentStep, nextStepNumber, totalSteps, nextRole);

            return savedTask;
        }

        // 4. Son adım tamamlandıysa veya talep reddedildiyse iş akışını sonuçlandır
        WorkflowState nextWorkflowState = approved ? WorkflowState.COMPLETED : WorkflowState.REJECTED;
        instance.setCurrentState(nextWorkflowState);
        instance.setCompletedAt(LocalDateTime.now());
        workflowInstanceRepository.save(instance);

        if (approved && instance.getContextJson() != null) {
            applyRoleUpgradeIfNeeded(instance.getContextJson(), decidedBy);
        }

        auditLogService.record(
                "WORKFLOW_INSTANCE",
                instance.getWorkflowCode(),
                "WORKFLOW_" + nextWorkflowState.name(),
                decidedBy,
                "Onay kararı sonrası iş akışı güncellendi: " + decisionStatus.name() + stepInfo,
                instance.getContextJson()
        );

        return savedTask;
    }

    private String updateChainStepsJson(String existingJson, int currentStep, String decision, String decidedBy, String reason, boolean activateNext) {
        try {
            if (existingJson == null || existingJson.isBlank()) {
                return "[]";
            }
            JsonNode root = objectMapper.readTree(existingJson);
            if (!root.isArray()) {
                return existingJson;
            }
            ArrayNode arrayNode = (ArrayNode) root;
            for (JsonNode node : arrayNode) {
                if (node.isObject()) {
                    ObjectNode stepObj = (ObjectNode) node;
                    int stepNum = stepObj.path("step").asInt();
                    if (stepNum == currentStep) {
                        stepObj.put("status", decision);
                        stepObj.put("decidedBy", decidedBy);
                        if (reason != null && !reason.isBlank()) {
                            stepObj.put("reason", reason);
                        }
                    } else if (activateNext && stepNum == currentStep + 1) {
                        stepObj.put("status", "PENDING");
                    }
                }
            }
            return objectMapper.writeValueAsString(arrayNode);
        } catch (Exception e) {
            log.warn("ApprovalService: Failed to update chainStepsJson: {}", e.getMessage());
            return existingJson;
        }
    }

    private String extractRoleForStep(String chainJson, int targetStep) {
        try {
            JsonNode root = objectMapper.readTree(chainJson);
            if (root.isArray()) {
                for (JsonNode node : root) {
                    if (node.path("step").asInt() == targetStep) {
                        return node.path("role").asText("ROLE_ADMIN");
                    }
                }
            }
        } catch (Exception e) {
            log.warn("ApprovalService: Failed to extract role for step {}: {}", targetStep, e.getMessage());
        }
        return "ROLE_ADMIN";
    }

    private void applyRoleUpgradeIfNeeded(String contextJson, String approvedBy) {
        try {
            JsonNode node = objectMapper.readTree(contextJson);
            if (node.has("targetUsername") && node.has("requestedRole")) {
                String targetUsername = node.get("targetUsername").asText();
                String requestedRoleName = node.get("requestedRole").asText();

                User targetUser = userRepository.findByUsername(targetUsername).orElse(null);
                Role newRole = roleRepository.findByName(requestedRoleName).orElse(null);

                if (targetUser != null && newRole != null) {
                    targetUser.getRoles().clear();
                    targetUser.getRoles().add(newRole);
                    userRepository.save(targetUser);

                    auditLogService.record(
                            "IAM_ROLE",
                            targetUsername,
                            "ROLE_UPGRADED",
                            approvedBy,
                            targetUsername + " kullanıcısının rolü " + requestedRoleName + " olarak güncellendi.",
                            contextJson
                    );
                }
            }
        } catch (Exception e) {
            log.warn("ApprovalService: Could not process role upgrade payload: {}", e.getMessage());
        }
    }
}