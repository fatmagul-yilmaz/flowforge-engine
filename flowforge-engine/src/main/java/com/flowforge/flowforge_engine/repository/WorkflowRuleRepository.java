package com.flowforge.flowforge_engine.repository;

import com.flowforge.flowforge_engine.model.WorkflowRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WorkflowRuleRepository extends JpaRepository<WorkflowRule, Long> {
    List<WorkflowRule> findByEventTypeAndActiveTrueOrderByPriorityAsc(String eventType);
    List<WorkflowRule> findAllByOrderByPriorityAsc();
}