package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
import com.flowforge.flowforge_engine.dto.UserResponseDto;

import java.util.List;

public interface UserService {
    UserResponseDto createUser(CreateUserRequestDto request);
    UserResponseDto getUserByUsername(String username);
    List<UserResponseDto> getAllUsers();
}