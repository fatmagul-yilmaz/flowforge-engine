package com.flowforge.flowforge_engine.dto;

import com.flowforge.flowforge_engine.model.enums.RuleActionType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateRuleRequest {

    @NotBlank(message = "Kural adı zorunludur.")
    private String name;

    private String description;

    @NotBlank(message = "Event tipi (eventType) zorunludur.")
    private String eventType;

    @NotBlank(message = "Koşul JSON dizisi (conditionsJson) zorunludur.")
    private String conditionsJson;

    @NotNull(message = "Aksiyon tipi (actionType) zorunludur.")
    private RuleActionType actionType;

    private String actionConfigJson;

    private Integer priority = 100;
}