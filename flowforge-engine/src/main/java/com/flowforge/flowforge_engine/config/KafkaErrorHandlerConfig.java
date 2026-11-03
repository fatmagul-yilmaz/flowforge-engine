package com.flowforge.flowforge_engine.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

@Slf4j
@Configuration
public class KafkaErrorHandlerConfig {

    @Bean
    public DefaultErrorHandler errorHandler(KafkaTemplate<String, String> kafkaTemplate) {
        // Hata durumunda mesajı Dead Letter Topic (DLT) kuyruğuna gönderen recoverer
        DeadLetterPublishingRecoverer recoverer = new DeadLetterPublishingRecoverer(kafkaTemplate,
                (record, ex) -> {
                    log.error("Kafka ErrorHandler: Message failed after retries. Sending to DLT topic: {}.DLT", record.topic(), ex);
                    return new org.apache.kafka.common.TopicPartition(record.topic() + ".dlt", record.partition());
                });

        // 2 saniye aralıklarla maksimum 3 kez yeniden deneme (FixedBackOff)
        FixedBackOff backOff = new FixedBackOff(2000L, 3L);

        return new DefaultErrorHandler(recoverer, backOff);
    }
}