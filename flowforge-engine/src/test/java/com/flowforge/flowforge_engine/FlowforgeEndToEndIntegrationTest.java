package com.flowforge.flowforge_engine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flowforge.flowforge_engine.repository.ApprovalTaskRepository;
import com.flowforge.flowforge_engine.service.impl.EventConsumerService;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.MediaType;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.KafkaContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Testcontainers
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class FlowforgeEndToEndIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("flowforge_test_db")
            .withUsername("test_user")
            .withPassword("test_pass");

    @Container
    static KafkaContainer kafka = new KafkaContainer(
            DockerImageName.parse("confluentinc/cp-kafka:7.5.0")
    );

    @Container
    static GenericContainer<?> redis = new GenericContainer<>(DockerImageName.parse("redis:7-alpine"))
            .withExposedPorts(6379);

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.kafka.bootstrap-servers", kafka::getBootstrapServers);
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getMappedPort(6379));
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ApprovalTaskRepository approvalTaskRepository;

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    @SpyBean
    private EventConsumerService eventConsumerService;

    private static String jwtToken;
    private static String createdTaskCode;

    @Test
    @Order(1)
    void shouldRegisterAndAuthenticateUser() throws Exception {
        String registerPayload = """
                {
                  "username": "integration_admin",
                  "email": "admin@test.io",
                  "password": "Password123!"
                }
                """;

        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(registerPayload))
                .andExpect(status().isCreated());

        String loginPayload = """
                {
                  "username": "integration_admin",
                  "password": "Password123!"
                }
                """;

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        JsonNode json = objectMapper.readTree(loginResult.getResponse().getContentAsString());
        jwtToken = json.get("token").asText();
        assertThat(jwtToken).isNotBlank();
    }

    @Test
    @Order(2)
    void shouldCreateRuleAndTriggerApprovalWorkflowViaOutboxAndKafka() throws Exception {
        String rulePayload = """
                {
                  "name": "High Value Transfer Rule",
                  "description": "10.000 TL üzeri transferlerde onay zorunlu",
                  "eventType": "PAYMENT_CREATED",
                  "conditionsJson": "[{\\"field\\":\\"amount\\",\\"operator\\":\\"GT\\",\\"value\\":10000}]",
                  "actionType": "REQUIRE_APPROVAL",
                  "actionConfigJson": "{\\"assignedRole\\":\\"ROLE_ADMIN\\",\\"taskTitle\\":\\"Transfer Onayı\\"}",
                  "priority": 1
                }
                """;

        mockMvc.perform(post("/api/v1/rules")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(rulePayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("High Value Transfer Rule"));

        String eventPayload = """
                {
                  "eventId": "evt-it-2026-999",
                  "aggregateType": "PAYMENT",
                  "aggregateId": "PAY-999",
                  "eventType": "PAYMENT_CREATED",
                  "payload": "{\\"amount\\": 25000, \\"currency\\": \\"TRY\\"}"
                }
                """;

        mockMvc.perform(post("/api/v1/events")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(eventPayload))
                .andExpect(status().is2xxSuccessful());

        await().atMost(Duration.ofSeconds(15))
                .pollInterval(Duration.ofMillis(500))
                .untilAsserted(() -> {
                    MvcResult pendingResult = mockMvc.perform(get("/api/v1/approvals/pending")
                                    .header("Authorization", "Bearer " + jwtToken))
                            .andExpect(status().isOk())
                            .andReturn();

                    JsonNode tasks = objectMapper.readTree(pendingResult.getResponse().getContentAsString());
                    assertThat(tasks.isArray()).isTrue();
                    assertThat(tasks).isNotEmpty();
                    assertThat(tasks.get(0).get("workflowInstance").get("currentState").asText())
                            .isEqualTo("WAITING_FOR_APPROVAL");
                    createdTaskCode = tasks.get(0).get("taskCode").asText();
                });

        assertThat(createdTaskCode).as("Onay görevi Kafka akışı sonrası oluşturulmalı").isNotBlank();
    }

    @Test
    @Order(3)
    void shouldApproveTaskCompleteWorkflowAndRejectDuplicateDecision() throws Exception {
        String approvePayload = """
                {
                  "reason": "Entegrasyon testi onayı"
                }
                """;

        // İlk onay kararı -> 200 OK ve Workflow COMPLETED
        mockMvc.perform(post("/api/v1/approvals/" + createdTaskCode + "/approve")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(approvePayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.workflowInstance.currentState").value("COMPLETED"));

        // Aynı göreve ikinci karar -> 400 Bad Request (İş kuralı doğrulaması)
        mockMvc.perform(post("/api/v1/approvals/" + createdTaskCode + "/approve")
                        .header("Authorization", "Bearer " + jwtToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(approvePayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Bu görev zaten sonuçlandırılmış. Mevcut durum: APPROVED"));

        // AuditLog kayıtlarının oluştuğunu doğrula
        mockMvc.perform(get("/api/v1/audit-logs")
                        .header("Authorization", "Bearer " + jwtToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(greaterThanOrEqualTo(4)));
    }

    @Test
    @Order(4)
    void shouldEnforceIdempotencyWhenDuplicateEventIsPublishedToKafka() throws Exception {
        long initialTaskCount = approvalTaskRepository.count();

        // Daha önce PROCESSED olarak işaretlenen evt-it-2026-999 olayını doğrudan Kafka topic'ine tekrar bas
        String duplicateKafkaMessage = """
                {
                  "eventId": "evt-it-2026-999",
                  "eventType": "PAYMENT_CREATED",
                  "payload": "{\\"amount\\": 25000, \\"currency\\": \\"TRY\\"}"
                }
                """;

        kafkaTemplate.send("flowforge-events", "PAY-999", duplicateKafkaMessage).get();

        // Consumer mesajı işlese bile idempotency koruması sayesinde yeni task/workflow oluşmamalı
        await().during(Duration.ofSeconds(3))
                .atMost(Duration.ofSeconds(5))
                .untilAsserted(() -> assertThat(approvalTaskRepository.count()).isEqualTo(initialTaskCount));
    }

    @Test
    @Order(5)
    void shouldRouteMalformedPayloadToDeadLetterTopicAfterRetries() throws Exception {
        String malformedJsonPayload = "{ invalid-json-payload-for-dlt-test ";

        kafkaTemplate.send("flowforge-events", "DLT-KEY-1", malformedJsonPayload).get();

        // Retry mekanizması tamamlandıktan sonra mesajın flowforge-events.dlt listener'ına düştüğünü doğrula
        await().atMost(Duration.ofSeconds(15))
                .pollInterval(Duration.ofMillis(500))
                .untilAsserted(() -> verify(eventConsumerService, atLeastOnce())
                        .consumeDltEvent(contains("invalid-json-payload-for-dlt-test")));
    }
}