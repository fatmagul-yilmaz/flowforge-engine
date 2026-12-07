package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

        // 2. Departman / Rol Yetki Kontrolü: Görev hangi role atandıysa o rol (veya Müdür) onaylayabilir
        boolean isAdmin = actorRoles.contains("ROLE_ADMIN");
        boolean hasAssignedRole = actorRoles.contains(task.getAssignedRole());
        if (!isAdmin && !hasAssignedRole) {
            throw new BadRequestException("Bu görevi onaylama yetkiniz bulunmuyor. Sorumlu birim: " + task.getAssignedRole());
        }

        ApprovalStatus decisionStatus = approved ? ApprovalStatus.APPROVED : ApprovalStatus.REJECTED;
        task.setStatus(decisionStatus);
        task.setDecisionBy(decidedBy);
        task.setDecisionReason(reason);
        task.setDecidedAt(LocalDateTime.now());
        ApprovalTask savedTask = approvalTaskRepository.save(task);

        WorkflowInstance instance = task.getWorkflowInstance();
        WorkflowState nextWorkflowState = approved ? WorkflowState.COMPLETED : WorkflowState.REJECTED;
        instance.setCurrentState(nextWorkflowState);
        instance.setCompletedAt(LocalDateTime.now());
        workflowInstanceRepository.save(instance);

        // 3. Eğer bu bir Rol Yükseltme (İK / Muhasebe) talebiyse ve onaylandıysa kullanıcının rolünü güncelle
        if (approved && instance.getContextJson() != null) {
            applyRoleUpgradeIfNeeded(instance.getContextJson(), decidedBy);
        }

        String auditAction = approved ? "TASK_APPROVED" : "TASK_REJECTED";
        auditLogService.record(
                "APPROVAL_TASK",
                taskCode,
                auditAction,
                decidedBy,
                reason,
                instance.getContextJson()
        );

        auditLogService.record(
                "WORKFLOW_INSTANCE",
                instance.getWorkflowCode(),
                "WORKFLOW_" + nextWorkflowState.name(),
                decidedBy,
                "Onay kararı sonrası iş akışı güncellendi: " + decisionStatus.name(),
                instance.getContextJson()
        );

        return savedTask;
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
                    log.info("ApprovalService: User {} upgraded to role {} by {}", targetUsername, requestedRoleName, approvedBy);
                }
            }
        } catch (Exception e) {
            log.warn("ApprovalService: Could not process role upgrade payload: {}", e.getMessage());
        }
    }
}