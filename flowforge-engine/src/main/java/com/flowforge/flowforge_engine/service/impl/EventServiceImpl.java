package com.flowforge.flowforge_engine.service.impl;

import com.flowforge.flowforge_engine.dto.EventRequestDto;
import com.flowforge.flowforge_engine.exception.BadRequestException;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.model.OutboxEvent;
import com.flowforge.flowforge_engine.repository.EventRepository;
import com.flowforge.flowforge_engine.repository.OutboxRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class EventServiceImpl {

    private final EventRepository eventRepository;
    private final OutboxRepository outboxRepository;

    @Transactional
    public void processIncomingEvent(EventRequestDto dto) {
        // Idempotency Kontrolü: Aynı event_id önceden işlendi mi?
        if (eventRepository.existsByEventId(dto.getEventId())) {
            throw new BadRequestException("Duplicate event! Event with ID " + dto.getEventId() + " already exists.");
        }

        // 1. Event kaydını oluştur
        EventRecord eventRecord = EventRecord.builder()
                .eventId(dto.getEventId())
                .eventType(dto.getEventType())
                .payload(dto.getPayload())
                .status("RECEIVED")
                .build();
        eventRepository.save(eventRecord);

        // 2. Aynı Transaction içinde Outbox kaydını at (Transactional Outbox Pattern)
        OutboxEvent outboxEvent = OutboxEvent.builder()
                .eventId(dto.getEventId())
                .aggregateType(dto.getAggregateType())
                .aggregateId(dto.getAggregateId())
                .eventType(dto.getEventType())
                .payload(dto.getPayload())
                .processed(false)
                .build();
        outboxRepository.save(outboxEvent);
    }
}