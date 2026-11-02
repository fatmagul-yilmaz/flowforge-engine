package com.flowforge.flowforge_engine.service.impl;

import com.flowforge.flowforge_engine.config.KafkaConfig;
import com.flowforge.flowforge_engine.model.OutboxEvent;
import com.flowforge.flowforge_engine.repository.OutboxRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class OutboxPublisherService {

    private final OutboxRepository outboxRepository;
    private final KafkaTemplate<String, String> kafkaTemplate;

    @Scheduled(fixedDelay = 5000) // Her 5 saniyede bir çalışır
    @Transactional
    public void publishOutboxEvents() {
        List<OutboxEvent> unprocessedEvents = outboxRepository.findByProcessedFalse();

        if (unprocessedEvents.isEmpty()) {
            return;
        }

        log.info("OutboxPublisher: Found {} unprocessed event(s) to publish.", unprocessedEvents.size());

        for (OutboxEvent event : unprocessedEvents) {
            try {
                // Outbox kaydını Kafka Topic'ine fırlatıyoruz
                kafkaTemplate.send(KafkaConfig.FLOWFORGE_EVENTS_TOPIC, event.getAggregateId(), event.getPayload())
                        .whenComplete((result, ex) -> {
                            if (ex == null) {
                                log.info("OutboxPublisher: Event successfully sent to Kafka. EventID: {}, Partition: {}, Offset: {}",
                                        event.getEventId(),
                                        result.getRecordMetadata().partition(),
                                        result.getRecordMetadata().offset());
                            } else {
                                log.error("OutboxPublisher: Failed to send event to Kafka. EventID: {}", event.getEventId(), ex);
                            }
                        });

                // Kafka'ya iletilen kaydı işlendi olarak işaretliyoruz
                event.setProcessed(true);
                outboxRepository.save(event);

            } catch (Exception e) {
                log.error("OutboxPublisher: Exception occurred while publishing eventID: {}", event.getEventId(), e);
            }
        }
    }
}