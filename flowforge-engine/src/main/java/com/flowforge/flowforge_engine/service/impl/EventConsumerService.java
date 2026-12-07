package com.flowforge.flowforge_engine.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flowforge.flowforge_engine.config.KafkaConfig;
import com.flowforge.flowforge_engine.model.EventRecord;
import com.flowforge.flowforge_engine.model.WorkflowRule;
import com.flowforge.flowforge_engine.repository.EventRepository;
import com.flowforge.flowforge_engine.service.RuleEngineService;
import com.flowforge.flowforge_engine.service.WorkflowOrchestratorService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventConsumerService {

    private final EventRepository eventRepository;
    private final RuleEngineService ruleEngineService;
    private final WorkflowOrchestratorService workflowOrchestratorService;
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
                // Canlı DLT demo testi için kasıtlı hata simülasyonu
                if ("SIMULATE_DLT_FAILURE".equals(eventRecord.getEventType())) {
                    log.warn("EventConsumer [DLT TEST]: Simulating failure for eventId={}. Routing to DLT after retries...", eventId);
                    throw new RuntimeException("Simulated poison-pill event failure for DLT verification");
                }

                JsonNode eventDataNode = extractEventPayloadNode(jsonNode, eventRecord);
                String normalizedPayloadJson = eventDataNode != null ? eventDataNode.toString() : "{}";

                List<WorkflowRule> matchingRules = ruleEngineService.evaluateMatchingRules(
                        eventRecord.getEventType(),
                        eventDataNode
                );

                if (matchingRules.isEmpty()) {
                    log.info("EventConsumer: No active rules matched for eventId={} (type={}).",
                            eventId, eventRecord.getEventType());
                } else {
                    // En yüksek öncelikli eşleşen kuralı çalıştır (tek olay için çift onay açılmasını önler)
                    WorkflowRule highestPriorityRule = matchingRules.get(0);
                    workflowOrchestratorService.triggerWorkflow(eventRecord, highestPriorityRule, normalizedPayloadJson);
                }

                eventRecord.setStatus("PROCESSED");
                eventRepository.save(eventRecord);
                log.info("EventConsumer: Event with ID {} successfully processed and marked as PROCESSED.", eventId);
            }

        } catch (Exception e) {
            log.error("EventConsumer: Error occurred while consuming event payload: {}", payload, e);
            throw new RuntimeException(e);
        }
    }

    private JsonNode extractEventPayloadNode(JsonNode kafkaMessageNode, EventRecord eventRecord) {
        try {
            JsonNode rawPayload = kafkaMessageNode.has("payload")
                    ? kafkaMessageNode.get("payload")
                    : (eventRecord.getPayload() != null ? objectMapper.readTree(eventRecord.getPayload()) : null);

            if (rawPayload == null || rawPayload.isNull()) {
                return kafkaMessageNode;
            }
            if (rawPayload.isTextual()) {
                return objectMapper.readTree(rawPayload.asText());
            }
            return rawPayload;
        } catch (Exception e) {
            log.warn("EventConsumer: Could not parse inner payload as JSON, falling back to root message node.");
            return kafkaMessageNode;
        }
    }

    @KafkaListener(topics = "flowforge-events.dlt", groupId = "flowforge-dlt-group")
    public void consumeDltEvent(String payload) {
        log.error("EventConsumer [DLT MONITOR]: Received failed event from DLT topic. Payload: {}", payload);
    }
}