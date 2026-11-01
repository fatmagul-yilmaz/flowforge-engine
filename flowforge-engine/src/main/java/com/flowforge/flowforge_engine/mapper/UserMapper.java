package com.flowforge.flowforge_engine.mapper;

import com.flowforge.flowforge_engine.dto.UserResponseDto;
import com.flowforge.flowforge_engine.model.User;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring")
public interface UserMapper {

    @Mapping(target = "roles", expression = "java(user.getRoles().stream().map(role -> role.getName()).collect(java.util.stream.Collectors.toSet()))")
    UserResponseDto toDto(User user);
}