package com.flowforge.flowforge_engine.repository;

import com.flowforge.flowforge_engine.model.ApprovalTask;
import com.flowforge.flowforge_engine.model.enums.ApprovalStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ApprovalTaskRepository extends JpaRepository<ApprovalTask, Long> {
    Optional<ApprovalTask> findByTaskCode(String taskCode);

    @Query("SELECT t FROM ApprovalTask t JOIN FETCH t.workflowInstance ORDER BY t.createdAt DESC")
    List<ApprovalTask> findAllWithWorkflowOrderByCreatedAtDesc();

    @Query("SELECT t FROM ApprovalTask t JOIN FETCH t.workflowInstance WHERE t.status = :status ORDER BY t.createdAt DESC")
    List<ApprovalTask> findByStatusWithWorkflowOrderByCreatedAtDesc(ApprovalStatus status);

    long countByStatus(ApprovalStatus status);
}