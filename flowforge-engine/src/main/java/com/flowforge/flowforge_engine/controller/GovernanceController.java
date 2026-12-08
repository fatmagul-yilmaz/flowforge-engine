package com.flowforge.flowforge_engine.controller;

import com.flowforge.flowforge_engine.dto.ApprovalDecisionRequest;
import com.flowforge.flowforge_engine.dto.CreateRuleRequest;
import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.AuditLog;
import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.WorkflowRule;
import com.flowforge.flowforge_engine.repository.WorkflowInstanceRepository;
import com.flowforge.flowforge_engine.repository.WorkflowRuleRepository;
import com.flowforge.flowforge_engine.service.ApprovalService;
import com.flowforge.flowforge_engine.service.AuditLogService;
import com.flowforge.flowforge_engine.service.RuleEngineService;
import com.flowforge.flowforge_engine.service.SlaMonitorScheduler;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class GovernanceController {

    private final SlaMonitorScheduler slaMonitorScheduler;
    private final ApprovalService approvalService;
    private final WorkflowRuleRepository workflowRuleRepository;
    private final WorkflowInstanceRepository workflowInstanceRepository;
    private final RuleEngineService ruleEngineService;
    private final AuditLogService auditLogService;

    // --- 1. DİNAMİK KURAL YÖNETİMİ (SADECE MÜDÜR / ADMIN) ---

    @GetMapping("/rules")
    public ResponseEntity<List<WorkflowRule>> getAllRules() {
        return ResponseEntity.ok(workflowRuleRepository.findAll());
    }

    @PostMapping("/rules")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<WorkflowRule> createRule(@Valid @RequestBody CreateRuleRequest request,
                                                   Authentication authentication) {
        WorkflowRule rule = WorkflowRule.builder()
                .name(request.getName())
                .description(request.getDescription())
                .eventType(request.getEventType())
                .conditionsJson(request.getConditionsJson())
                .actionType(request.getActionType())
                .actionConfigJson(request.getActionConfigJson())
                .priority(request.getPriority() != null ? request.getPriority() : 100)
                .active(true)
                .build();

        WorkflowRule saved = workflowRuleRepository.save(rule);
        ruleEngineService.evictRulesCache(saved.getEventType());

        String actor = authentication != null ? authentication.getName() : "ADMIN";
        auditLogService.record(
                "WORKFLOW_RULE",
                String.valueOf(saved.getId()),
                "RULE_CREATED",
                actor,
                "Yeni kural tanımlandı: " + saved.getName(),
                saved.getConditionsJson()
        );

        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    // --- 2. İNSAN ONAYI (MÜDÜR, İK VE MUHASEBE ROLLERİ) ---

    @GetMapping("/approvals")
    public ResponseEntity<List<ApprovalTask>> getAllApprovalTasks() {
        return ResponseEntity.ok(approvalService.getAllTasks());
    }

    @GetMapping("/approvals/pending")
    public ResponseEntity<List<ApprovalTask>> getPendingApprovals() {
        return ResponseEntity.ok(approvalService.getPendingTasks());
    }

    @PostMapping("/approvals/{taskCode}/approve")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR', 'ACCOUNTANT')")
    public ResponseEntity<ApprovalTask> approveTask(@PathVariable String taskCode,
                                                    @Valid @RequestBody ApprovalDecisionRequest request,
                                                    Authentication authentication) {
        String actor = authentication.getName();
        Set<String> roles = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        ApprovalTask updated = approvalService.decide(taskCode, true, actor, roles, request.getReason());
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/approvals/{taskCode}/reject")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR', 'ACCOUNTANT')")
    public ResponseEntity<ApprovalTask> rejectTask(@PathVariable String taskCode,
                                                   @Valid @RequestBody ApprovalDecisionRequest request,
                                                   Authentication authentication) {
        String actor = authentication.getName();
        Set<String> roles = authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        ApprovalTask updated = approvalService.decide(taskCode, false, actor, roles, request.getReason());
        return ResponseEntity.ok(updated);
    }

    @PostMapping("/approvals/{taskCode}/simulate-sla")
    @PreAuthorize("hasAnyRole('ADMIN', 'HR', 'ACCOUNTANT')")
    public ResponseEntity<ApprovalTask> simulateSlaTimeout(@PathVariable String taskCode) {
        return ResponseEntity.ok(slaMonitorScheduler.simulateSlaTimeout(taskCode));
    }
    // --- 3. WORKFLOW INSTANCE & AUDIT LOG İZLEME ---

    @GetMapping("/workflows")
    public ResponseEntity<List<WorkflowInstance>> getAllWorkflows() {
        return ResponseEntity.ok(workflowInstanceRepository.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<AuditLog>> getAllAuditLogs() {
        return ResponseEntity.ok(auditLogService.getAllLogs());
    }

    @GetMapping("/audit-logs/{entityType}/{entityId}")
    public ResponseEntity<List<AuditLog>> getEntityAuditLogs(@PathVariable String entityType,
                                                             @PathVariable String entityId) {
        return ResponseEntity.ok(auditLogService.getLogsForEntity(entityType, entityId));
    }
}