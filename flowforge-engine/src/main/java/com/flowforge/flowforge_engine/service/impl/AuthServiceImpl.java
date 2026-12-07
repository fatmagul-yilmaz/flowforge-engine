package com.flowforge.flowforge_engine.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.flowforge.flowforge_engine.dto.AuthResponseDto;
import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
import com.flowforge.flowforge_engine.dto.EventRequestDto;
import com.flowforge.flowforge_engine.dto.LoginRequestDto;
import com.flowforge.flowforge_engine.exception.BadRequestException;
import com.flowforge.flowforge_engine.exception.ResourceNotFoundException;
import com.flowforge.flowforge_engine.model.Role;
import com.flowforge.flowforge_engine.model.User;
import com.flowforge.flowforge_engine.repository.RoleRepository;
import com.flowforge.flowforge_engine.repository.UserRepository;
import com.flowforge.flowforge_engine.security.JwtService;
import com.flowforge.flowforge_engine.service.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EventServiceImpl eventService;
    private final ObjectMapper objectMapper;

    @Override
    @Transactional
    public AuthResponseDto register(CreateUserRequestDto request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new BadRequestException("Bu kullanıcı adı zaten alınmış!");
        }

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new BadRequestException("Bu e-posta adresi zaten kayıtlı!");
        }

        Set<Role> roles = new HashSet<>();
        Role userRole = roleRepository.findByName("ROLE_USER")
                .orElseThrow(() -> new ResourceNotFoundException("Varsayılan ROLE_USER bulunamadı!"));
        roles.add(userRole);

        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .isActive(true)
                .roles(roles)
                .build();

        userRepository.save(user);

        String requestedRole = request.getRequestedRole();
        boolean needsApproval = "ROLE_HR".equals(requestedRole) || "ROLE_ACCOUNTANT".equals(requestedRole);

        if (needsApproval) {
            try {
                String roleLabel = "ROLE_HR".equals(requestedRole) ? "İnsan Kaynakları (İK)" : "Muhasebe";
                Map<String, Object> payloadMap = new LinkedHashMap<>();
                payloadMap.put("requestedBy", user.getUsername());
                payloadMap.put("targetUsername", user.getUsername());
                payloadMap.put("requestedRole", requestedRole);
                payloadMap.put("reason", user.getUsername() + " kullanıcısı " + roleLabel + " departman yetkisi talep etti.");

                EventRequestDto roleEvent = new EventRequestDto();
                roleEvent.setEventId("evt-role-" + UUID.randomUUID().toString().substring(0, 8));
                roleEvent.setAggregateType("IAM_ROLE");
                roleEvent.setAggregateId(user.getUsername());
                roleEvent.setEventType("ROLE_UPGRADE_REQUESTED");
                roleEvent.setPayload(objectMapper.writeValueAsString(payloadMap));

                eventService.processIncomingEvent(roleEvent);
                log.info("AuthService: Role upgrade workflow triggered for user={} requesting {}", user.getUsername(), requestedRole);
            } catch (Exception e) {
                log.error("AuthService: Failed to trigger role upgrade workflow for {}", user.getUsername(), e);
            }
        }

        String token = jwtService.generateToken(user.getUsername());
        List<String> roleNames = user.getRoles().stream().map(Role::getName).toList();

        return AuthResponseDto.builder()
                .token(token)
                .username(user.getUsername())
                .roles(roleNames)
                .message(needsApproval
                        ? "Kayıt başarılı! Departman yetki talebiniz Müdür onayına iletildi."
                        : "Kullanıcı kaydı başarıyla tamamlandı.")
                .build();
    }

    @Override
    public AuthResponseDto login(LoginRequestDto request) {
        User user = userRepository.findByUsername(request.getUsername())
                .orElseThrow(() -> new BadRequestException("Geçersiz kullanıcı adı veya şifre!"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new BadRequestException("Geçersiz kullanıcı adı veya şifre!");
        }

        String token = jwtService.generateToken(user.getUsername());
        List<String> roleNames = user.getRoles().stream().map(Role::getName).toList();

        return AuthResponseDto.builder()
                .token(token)
                .username(user.getUsername())
                .roles(roleNames)
                .message("Giriş başarılı")
                .build();
    }
}