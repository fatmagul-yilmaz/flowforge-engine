package com.flowforge.flowforge_engine.service.impl;

import com.flowforge.flowforge_engine.dto.AuthResponseDto;
import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AuthServiceImpl implements AuthService {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @Override
    @Transactional
    public AuthResponseDto register(CreateUserRequestDto request) {
        if (userRepository.existsByUsername(request.getUsername())) {
            throw new BadRequestException("Username is already taken!");
        }

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new BadRequestException("Email is already registered!");
        }

        Set<Role> roles = new HashSet<>();
        Role userRole = roleRepository.findByName("ROLE_USER")
                .orElseThrow(() -> new ResourceNotFoundException("Default ROLE_USER not found!"));
        roles.add(userRole);

        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword())) // BCrypt ile hash'leme
                .firstName(request.getFirstName())
                .lastName(request.getLastName())
                .isActive(true)
                .roles(roles)
                .build();

        userRepository.save(user);

        String token = jwtService.generateToken(user.getUsername());

        return AuthResponseDto.builder()
                .token(token)
                .username(user.getUsername())
                .message("User registered successfully")
                .build();
    }

    @Override
    public AuthResponseDto login(LoginRequestDto request) {
        User user = userRepository.findByUsername(request.getUsername())
                .orElseThrow(() -> new BadRequestException("Invalid username or password!"));

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new BadRequestException("Invalid username or password!");
        }

        String token = jwtService.generateToken(user.getUsername());

        return AuthResponseDto.builder()
                .token(token)
                .username(user.getUsername())
                .message("Login successful")
                .build();
    }
}