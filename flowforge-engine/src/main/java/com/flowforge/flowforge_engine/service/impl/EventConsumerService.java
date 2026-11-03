package com.flowforge.flowforge_engine.service.impl;

import com.flowforge.flowforge_engine.config.KafkaConfig;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.repository.EventRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventConsumerService {

    private final EventRepository eventRepository;
    private final ObjectMapper objectMapper;

    @KafkaListener(topics = KafkaConfig.FLOWFORGE_EVENTS_TOPIC, groupId = "flowforge-group")
    @Transactional
    public void consumeEvent(String payload) {
        log.info("EventConsumer: Received raw event payload from Kafka: {}", payload);

        try {
            JsonNode jsonNode = objectMapper.readTree(payload);
            String eventId = jsonNode.has("eventId") ? jsonNode.get("eventId").asText() : null;

            if (eventId == null) {
                log.warn("EventConsumer: Received payload without eventId. Skipping processing.");
                return;
            }

            EventRecord eventRecord = eventRepository.findByEventId(eventId).orElse(null);

            if (eventRecord != null && "PROCESSED".equals(eventRecord.getStatus())) {
                log.warn("EventConsumer [IDEMPOTENCY TRIGGERED]: Event with ID {} has already been PROCESSED. Skipping.", eventId);
                return;
            }

            if (eventRecord != null) {
                eventRecord.setStatus("PROCESSED");
                eventRepository.save(eventRecord);
                log.info("EventConsumer: Event with ID {} successfully processed and marked as PROCESSED.", eventId);
            }

        } catch (Exception e) {
            log.error("EventConsumer: Error occurred while consuming event payload: {}", payload, e);
            throw new RuntimeException(e); // DLT mekanizmasının tetiklenmesi için exception fırlatıyoruz
        }
    }

    @KafkaListener(topics = "flowforge-events.dlt", groupId = "flowforge-dlt-group")
    public void consumeDltEvent(String payload) {
        log.error("EventConsumer [DLT MONITOR]: Received failed event from DLT topic. Payload: {}", payload);
    }
}