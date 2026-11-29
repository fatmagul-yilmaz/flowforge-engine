package com.flowforge.flowforge_engine.service;

import com.fasterxml.jackson.databind.JavaType;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flowforge.flowforge_engine.model.WorkflowRule;
import com.flowforge.flowforge_engine.repository.WorkflowRuleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

@Slf4j
@Service
@RequiredArgsConstructor
public class RuleEngineService {

    private static final String RULE_CACHE_PREFIX = "flowforge:rules:event:";
    private static final Duration RULE_CACHE_TTL = Duration.ofMinutes(15);

    private final WorkflowRuleRepository workflowRuleRepository;
    private final RedisTemplate<String, Object> redisTemplate;
    private final ObjectMapper objectMapper;

    public List<WorkflowRule> getActiveRulesForEventType(String eventType) {
        String cacheKey = RULE_CACHE_PREFIX + eventType;
        try {
            Object cached = redisTemplate.opsForValue().get(cacheKey);
            if (cached instanceof List<?> cachedList) {
                log.debug("RuleEngine [CACHE HIT]: Found {} active rules in Redis for eventType={}", cachedList.size(), eventType);
                JavaType listType = objectMapper.getTypeFactory().constructCollectionType(List.class, WorkflowRule.class);
                return objectMapper.convertValue(cachedList, listType);
            }
        } catch (Exception e) {
            log.warn("RuleEngine: Redis read failed for key={}, falling back to DB. Error: {}", cacheKey, e.getMessage());
        }

        List<WorkflowRule> rules = workflowRuleRepository.findByEventTypeAndActiveTrueOrderByPriorityAsc(eventType);
        try {
            redisTemplate.opsForValue().set(cacheKey, rules, RULE_CACHE_TTL);
            log.debug("RuleEngine [CACHE POPULATED]: Cached {} active rules for eventType={}", rules.size(), eventType);
        } catch (Exception e) {
            log.warn("RuleEngine: Redis write failed for key={}. Error: {}", cacheKey, e.getMessage());
        }
        return rules;
    }

    public void evictRulesCache(String eventType) {
        try {
            redisTemplate.delete(RULE_CACHE_PREFIX + eventType);
            log.info("RuleEngine [CACHE EVICTED]: Cleared rule cache for eventType={}", eventType);
        } catch (Exception e) {
            log.warn("RuleEngine: Failed to evict cache for eventType={}: {}", eventType, e.getMessage());
        }
    }

    public List<WorkflowRule> evaluateMatchingRules(String eventType, JsonNode payloadNode) {
        List<WorkflowRule> candidates = getActiveRulesForEventType(eventType);
        List<WorkflowRule> matched = new ArrayList<>();

        for (WorkflowRule rule : candidates) {
            if (matchesAllConditions(rule, payloadNode)) {
                log.info("RuleEngine [MATCH]: Rule '{}' (id={}) matched eventType={}", rule.getName(), rule.getId(), eventType);
                matched.add(rule);
            }
        }
        return matched;
    }

    private boolean matchesAllConditions(WorkflowRule rule, JsonNode payloadNode) {
        if (payloadNode == null || payloadNode.isNull()) {
            return false;
        }
        try {
            JsonNode conditionsNode = objectMapper.readTree(rule.getConditionsJson());
            if (conditionsNode == null || !conditionsNode.isArray() || conditionsNode.isEmpty()) {
                return true;
            }

            for (JsonNode condition : conditionsNode) {
                String field = condition.path("field").asText();
                String operator = condition.path("operator").asText().toUpperCase(Locale.ROOT);
                JsonNode expectedNode = condition.get("value");

                JsonNode actualNode = extractFieldNode(payloadNode, field);
                if (actualNode == null || actualNode.isNull() || expectedNode == null) {
                    return false;
                }

                if (!evaluateSingleCondition(actualNode, operator, expectedNode)) {
                    return false;
                }
            }
            return true;
        } catch (Exception e) {
            log.error("RuleEngine: Failed to evaluate conditions for rule id={}: {}", rule.getId(), e.getMessage());
            return false;
        }
    }

    private JsonNode extractFieldNode(JsonNode root, String fieldPath) {
        String[] parts = fieldPath.split("\\.");
        JsonNode current = root;
        for (String part : parts) {
            if (current == null || !current.has(part)) {
                return null;
            }
            current = current.get(part);
        }
        return current;
    }

    private boolean evaluateSingleCondition(JsonNode actualNode, String operator, JsonNode expectedNode) {
        return switch (operator) {
            case "EQ", "EQUALS" -> compareEquals(actualNode, expectedNode);
            case "NEQ", "NOT_EQUALS" -> !compareEquals(actualNode, expectedNode);
            case "GT" -> compareNumeric(actualNode, expectedNode) > 0;
            case "GTE" -> compareNumeric(actualNode, expectedNode) >= 0;
            case "LT" -> compareNumeric(actualNode, expectedNode) < 0;
            case "LTE" -> compareNumeric(actualNode, expectedNode) <= 0;
            case "CONTAINS" -> actualNode.asText().toLowerCase(Locale.ROOT)
                    .contains(expectedNode.asText().toLowerCase(Locale.ROOT));
            case "IN" -> evaluateInOperator(actualNode, expectedNode);
            default -> {
                log.warn("RuleEngine: Unsupported operator '{}'", operator);
                yield false;
            }
        };
    }

    private boolean compareEquals(JsonNode actualNode, JsonNode expectedNode) {
        if (actualNode.isNumber() && expectedNode.isNumber()) {
            return compareNumeric(actualNode, expectedNode) == 0;
        }
        if (actualNode.isBoolean() && expectedNode.isBoolean()) {
            return actualNode.asBoolean() == expectedNode.asBoolean();
        }
        return actualNode.asText().equalsIgnoreCase(expectedNode.asText());
    }

    private int compareNumeric(JsonNode actualNode, JsonNode expectedNode) {
        BigDecimal actual = new BigDecimal(actualNode.asText());
        BigDecimal expected = new BigDecimal(expectedNode.asText());
        return actual.compareTo(expected);
    }

    private boolean evaluateInOperator(JsonNode actualNode, JsonNode expectedNode) {
        if (expectedNode.isArray()) {
            String actualText = actualNode.asText();
            for (JsonNode item : expectedNode) {
                if (actualText.equalsIgnoreCase(item.asText())) {
                    return true;
                }
            }
        }
        return false;
    }
}