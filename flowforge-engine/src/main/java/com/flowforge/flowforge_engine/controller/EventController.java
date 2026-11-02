package com.flowforge.flowforge_engine.controller;

import com.flowforge.flowforge_engine.dto.EventRequestDto;
import com.flowforge.flowforge_engine.service.impl.EventServiceImpl;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/events")
@RequiredArgsConstructor
public class EventController {

    private final EventServiceImpl eventService;

    @PostMapping
    public ResponseEntity<String> ingestEvent(@Valid @RequestBody EventRequestDto requestDto) {
        eventService.processIncomingEvent(requestDto);
        return ResponseEntity.ok("Event accepted and registered into Transactional Outbox.");
    }
}