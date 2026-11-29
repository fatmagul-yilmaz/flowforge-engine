package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import com.flowforge.flowforge_engine.model.enums.WorkflowState;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import com.flowforge.flowforge_engine.repository.WorkflowInstanceRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class ApprovalService {

    private final ApprovalTaskRepository approvalTaskRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<ApprovalTask> getPendingTasks() {
        return approvalTaskRepository.findByStatusWithWorkflowOrderByCreatedAtDesc(ApprovalStatus.PENDING);
    }

    @Transactional(readOnly = true)
    public List<ApprovalTask> getAllTasks() {
        return approvalTaskRepository.findAllWithWorkflowOrderByCreatedAtDesc();
    }

    @Transactional
    public ApprovalTask decide(String taskCode, boolean approved, String decidedBy, String reason) {
        ApprovalTask task = approvalTaskRepository.findByTaskCode(taskCode)
                .orElseThrow(() -> new EntityNotFoundException("Onay görevi bulunamadı: " + taskCode));

        if (task.getStatus() != ApprovalStatus.PENDING) {
            throw new IllegalStateException("Bu görev zaten sonuçlandırılmış. Mevcut durum: " + task.getStatus());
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

        log.info("ApprovalService [{}]: Task {} decided by {} -> Workflow {} moved to {}",
                decisionStatus, taskCode, decidedBy, instance.getWorkflowCode(), nextWorkflowState);

        return savedTask;
    }
}