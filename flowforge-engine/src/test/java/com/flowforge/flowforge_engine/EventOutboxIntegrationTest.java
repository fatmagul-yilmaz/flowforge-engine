package com.flowforge.flowforge_engine;

import com.flowforge.flowforge_engine.dto.EventRequestDto;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.model.OutboxEvent;
import com.flowforge.flowforge_engine.repository.EventRepository;
import com.flowforge.flowforge_engine.repository.OutboxRepository;
import com.flowforge.flowforge_engine.service.impl.EventServiceImpl;
import com.flowforge.flowforge_engine.service.impl.OutboxPublisherService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;

class EventOutboxIntegrationTest extends BaseIntegrationTest {

    @Autowired
    private EventServiceImpl eventService;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private OutboxRepository outboxRepository;

    @Autowired
    private OutboxPublisherService outboxPublisherService;

    @Test
    @DisplayName("Transactional Outbox and Event Consumption Integration Test")
    void shouldProcessEventAndPublishToKafkaSuccessfully() {
        // GIVEN
        String uniqueEventId = "EVT-TEST-1001";
        EventRequestDto requestDto = new EventRequestDto();
        requestDto.setEventId(uniqueEventId);
        requestDto.setEventType("PAYMENT_FAILED");
        requestDto.setAggregateType("ORDER");
        requestDto.setAggregateId("ORD-550");
        requestDto.setPayload("{\"amount\": 12500, \"reason\": \"INSUFFICIENT_FUNDS\"}");

        // WHEN
        eventService.processIncomingEvent(requestDto);

        // THEN 1: Event veritabanına ve Outbox tablosuna yazılmalıdır
        Optional<EventRecord> savedEvent = eventRepository.findByEventId(uniqueEventId);
        assertTrue(savedEvent.isPresent());
        assertEquals("RECEIVED", savedEvent.get().getStatus());

        List<OutboxEvent> outboxEvents = outboxRepository.findByProcessedFalse();
        assertFalse(outboxEvents.isEmpty());

        // WHEN 2: Outbox Publisher tetiklenir
        outboxPublisherService.publishOutboxEvents();

        // THEN 2: Consumer mesajı alıp durumu PROCESSED yapana kadar bekle
        await().atMost(15, TimeUnit.SECONDS)
                .pollInterval(500, TimeUnit.MILLISECONDS)
                .untilAsserted(() -> {
                    Optional<EventRecord> processedEvent = eventRepository.findByEventId(uniqueEventId);
                    assertTrue(processedEvent.isPresent());
                    assertEquals("PROCESSED", processedEvent.get().getStatus());
                });
    }
}