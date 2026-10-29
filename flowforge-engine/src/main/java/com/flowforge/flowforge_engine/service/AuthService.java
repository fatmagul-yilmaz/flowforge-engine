package com.flowforge.flowforge_engine.service;

import com.flowforge.flowforge_engine.dto.AuthResponseDto;
import com.flowforge.flowforge_engine.dto.CreateUserRequestDto;
import com.flowforge.flowforge_engine.dto.LoginRequestDto;

public interface AuthService {
    AuthResponseDto register(CreateUserRequestDto request);
    AuthResponseDto login(LoginRequestDto request);
}