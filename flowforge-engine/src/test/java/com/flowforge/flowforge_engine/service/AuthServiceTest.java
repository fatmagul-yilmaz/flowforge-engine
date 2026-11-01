package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.dto.AuthResponseDto;
import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
import com.flowforge.flowforge_engine.dto.LoginRequestDto;
import com.flowforge.flowforge_engine.exception.BadRequestException;
import com.flowforge.flowforge_engine.model.Role;
import com.flowforge.flowforge_engine.model.User;
import com.flowforge.flowforge_engine.repository.RoleRepository;
import com.flowforge.flowforge_engine.repository.UserRepository;
import com.flowforge.flowforge_engine.security.JwtService;
import com.flowforge.flowforge_engine.service.impl.AuthServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @InjectMocks
    private AuthServiceImpl authService;

    private CreateUserRequestDto registerRequest;
    private LoginRequestDto loginRequest;
    private User user;
    private Role role;

    @BeforeEach
    void setUp() {
        role = Role.builder()
                .id(1L)
                .name("ROLE_USER")
                .description("Default User Role")
                .build();

        registerRequest = new CreateUserRequestDto();
        registerRequest.setUsername("authuser");
        registerRequest.setEmail("auth@example.com");
        registerRequest.setPassword("password123");

        loginRequest = new LoginRequestDto();
        loginRequest.setUsername("authuser");
        loginRequest.setPassword("password123");

        user = User.builder()
                .id(1L)
                .username("authuser")
                .email("auth@example.com")
                .password("encodedPassword")
                .isActive(true)
                .build();
    }

    @Test
    @DisplayName("register: Başarılı kayıt durumunda JWT token dönmeli")
    void register_ShouldSuccess_WhenValidRequest() {
        // Given
        when(userRepository.existsByUsername(registerRequest.getUsername())).thenReturn(false);
        when(userRepository.existsByEmail(registerRequest.getEmail())).thenReturn(false);
        when(roleRepository.findByName("ROLE_USER")).thenReturn(Optional.of(role));
        when(passwordEncoder.encode(registerRequest.getPassword())).thenReturn("encodedPassword");
        when(userRepository.save(any(User.class))).thenReturn(user);
        when(jwtService.generateToken("authuser")).thenReturn("mocked-jwt-token");

        // When
        AuthResponseDto response = authService.register(registerRequest);

        // Then
        assertNotNull(response);
        assertEquals("mocked-jwt-token", response.getToken());
        assertEquals("authuser", response.getUsername());
        assertEquals("User registered successfully", response.getMessage());

        verify(userRepository, times(1)).save(any(User.class));
    }

    @Test
    @DisplayName("login: Doğru kullanıcı adı ve şifre ile JWT token dönmeli")
    void login_ShouldSuccess_WhenValidCredentials() {
        // Given
        when(userRepository.findByUsername(loginRequest.getUsername())).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(loginRequest.getPassword(), user.getPassword())).thenReturn(true);
        when(jwtService.generateToken(user.getUsername())).thenReturn("mocked-jwt-token");

        // When
        AuthResponseDto response = authService.login(loginRequest);

        // Then
        assertNotNull(response);
        assertEquals("mocked-jwt-token", response.getToken());
        assertEquals("Login successful", response.getMessage());
    }

    @Test
    @DisplayName("login: Yanlış şifre girildiğinde BadRequestException fırlatmalı")
    void login_ShouldThrowBadRequestException_WhenInvalidPassword() {
        // Given
        when(userRepository.findByUsername(loginRequest.getUsername())).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(loginRequest.getPassword(), user.getPassword())).thenReturn(false);

        // When & Then
        BadRequestException exception = assertThrows(BadRequestException.class,
                () -> authService.login(loginRequest));

        assertEquals("Invalid username or password!", exception.getMessage());
        verify(jwtService, never()).generateToken(anyString());
    }
}