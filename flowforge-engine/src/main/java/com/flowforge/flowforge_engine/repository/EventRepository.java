package com.flowforge.flowforge_engine.repository;

import com.flowforge.flowforge_engine.model.EventRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface EventRepository extends JpaRepository<EventRecord, Long> {
    boolean existsByEventId(String eventId);
    Optional<EventRecord> findByEventId(String eventId);
}