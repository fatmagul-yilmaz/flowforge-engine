package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
import com.flowforge.flowforge_engine.dto.UserResponseDto;
import com.flowforge.flowforge_engine.exception.BadRequestException;
import com.flowforge.flowforge_engine.exception.ResourceNotFoundException;
import com.flowforge.flowforge_engine.model.Role;
import com.flowforge.flowforge_engine.model.User;
import com.flowforge.flowforge_engine.repository.RoleRepository;
import com.flowforge.flowforge_engine.repository.UserRepository;
import com.flowforge.flowforge_engine.service.impl.UserServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private RoleRepository roleRepository;

    @InjectMocks
    private UserServiceImpl userService;

    private CreateUserRequestDto createRequest;
    private User user;
    private Role role;

    @BeforeEach
    void setUp() {
        role = Role.builder()
                .id(1L)
                .name("ROLE_USER")
                .description("Default User Role")
                .build();

        createRequest = new CreateUserRequestDto();
        createRequest.setUsername("testuser");
        createRequest.setEmail("test@example.com");
        createRequest.setPassword("password123");
        createRequest.setFirstName("Test");
        createRequest.setLastName("User");

        user = User.builder()
                .id(1L)
                .username("testuser")
                .email("test@example.com")
                .password("password123")
                .firstName("Test")
                .lastName("User")
                .isActive(true)
                .build();
    }

    @Test
    @DisplayName("createUser: Başarılı şekilde kullanıcı oluşturulmalı")
    void createUser_ShouldSuccess_WhenValidRequest() {
        // Given
        when(userRepository.existsByUsername(createRequest.getUsername())).thenReturn(false);
        when(userRepository.existsByEmail(createRequest.getEmail())).thenReturn(false);
        when(roleRepository.findByName("ROLE_USER")).thenReturn(Optional.of(role));
        when(userRepository.save(any(User.class))).thenReturn(user);

        // When
        UserResponseDto response = userService.createUser(createRequest);

        // Then
        assertNotNull(response);
        assertEquals("testuser", response.getUsername());
        assertEquals("test@example.com", response.getEmail());

        verify(userRepository, times(1)).save(any(User.class));
    }

    @Test
    @DisplayName("createUser: Username zaten varsa BadRequestException fırlatmalı")
    void createUser_ShouldThrowBadRequestException_WhenUsernameExists() {
        // Given
        when(userRepository.existsByUsername(createRequest.getUsername())).thenReturn(true);

        // When & Then
        BadRequestException exception = assertThrows(BadRequestException.class,
                () -> userService.createUser(createRequest));

        assertEquals("Username is already taken!", exception.getMessage());
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    @DisplayName("getUserByUsername: Kullanıcı bulunursa DTO dönmeli")
    void getUserByUsername_ShouldReturnUser_WhenUserExists() {
        // Given
        when(userRepository.findByUsername("testuser")).thenReturn(Optional.of(user));

        // When
        UserResponseDto response = userService.getUserByUsername("testuser");

        // Then
        assertNotNull(response);
        assertEquals("testuser", response.getUsername());
        verify(userRepository, times(1)).findByUsername("testuser");
    }

    @Test
    @DisplayName("getUserByUsername: Kullanıcı bulunamazsa ResourceNotFoundException fırlatmalı")
    void getUserByUsername_ShouldThrowResourceNotFoundException_WhenUserDoesNotExist() {
        // Given
        when(userRepository.findByUsername("nonexistent")).thenReturn(Optional.empty());

        // When & Then
        ResourceNotFoundException exception = assertThrows(ResourceNotFoundException.class,
                () -> userService.getUserByUsername("nonexistent"));

        assertTrue(exception.getMessage().contains("User not found with username"));
    }
}