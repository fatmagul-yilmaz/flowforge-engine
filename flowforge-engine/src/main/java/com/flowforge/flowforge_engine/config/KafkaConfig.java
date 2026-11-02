package com.flowforge.flowforge_engine.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
public class KafkaConfig {

    public static final String FLOWFORGE_EVENTS_TOPIC = "flowforge-events";

    @Bean
    public NewTopic flowforgeEventsTopic() {
        return TopicBuilder.name(FLOWFORGE_EVENTS_TOPIC)
                .partitions(3)
                .replicas(1)
                .build();
    }
}