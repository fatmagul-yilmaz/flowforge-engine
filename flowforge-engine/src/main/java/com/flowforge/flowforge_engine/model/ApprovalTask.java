package com.flowforge.flowforge_engine.model;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(name = "approval_tasks")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class ApprovalTask extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "task_code", nullable = false, unique = true, length = 100)
    private String taskCode;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "workflow_instance_id", nullable = false)
    private WorkflowInstance workflowInstance;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "assigned_role", nullable = false, length = 50)
    private String assignedRole;

    @Column(name = "requested_by", length = 100)
    private String requestedBy;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ApprovalStatus status;

    @Column(name = "decision_by", length = 100)
    private String decisionBy;

    @Column(name = "decision_reason", columnDefinition = "TEXT")
    private String decisionReason;

    @Column(name = "decided_at")
    private LocalDateTime decidedAt;

    @Column(name = "step_number", nullable = false)
    @Builder.Default
    private Integer stepNumber = 1;

    @Column(name = "total_steps", nullable = false)
    @Builder.Default
    private Integer totalSteps = 1;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "chain_steps_json", columnDefinition = "jsonb")
    private String chainStepsJson;

    @Column(name = "sla_deadline")
    private LocalDateTime slaDeadline;

    @Column(nullable = false)
    @Builder.Default
    private Boolean escalated = false;

    @Column(name = "sla_breached", nullable = false)
    @Builder.Default
    private Boolean slaBreached = false;

    @Version
    @Column(nullable = false)
    private Long version;
}