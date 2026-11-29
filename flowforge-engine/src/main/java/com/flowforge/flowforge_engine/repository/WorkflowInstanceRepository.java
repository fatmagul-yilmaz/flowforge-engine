package com.flowforge.flowforge_engine.repository;

import com.flowforge.flowforge_engine.model.WorkflowInstance;
import com.flowforge.flowforge_engine.model.enums.WorkflowState;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface WorkflowInstanceRepository extends JpaRepository<WorkflowInstance, Long> {
    Optional<WorkflowInstance> findByWorkflowCode(String workflowCode);
    List<WorkflowInstance> findAllByOrderByCreatedAtDesc();
    List<WorkflowInstance> findByCurrentStateOrderByCreatedAtDesc(WorkflowState currentState);
    long countByCurrentState(WorkflowState currentState);
}