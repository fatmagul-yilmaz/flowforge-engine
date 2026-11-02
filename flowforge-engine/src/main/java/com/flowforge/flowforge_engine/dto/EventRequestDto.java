package com.flowforge.flowforge_engine.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class EventRequestDto {
    @NotBlank(message = "Event ID cannot be blank")
    private String eventId;

    @NotBlank(message = "Event type cannot be blank")
    private String eventType;

    @NotBlank(message = "Aggregate type cannot be blank")
    private String aggregateType;

    @NotBlank(message = "Aggregate ID cannot be blank")
    private String aggregateId;

    @NotBlank(message = "Payload cannot be blank")
    private String payload;
}