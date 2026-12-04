package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.NotBlank;

public record GoogleLoginRequest(
    @NotBlank(message = "El token de Google es obligatorio")
    String credential
) {}
