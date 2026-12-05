package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.NotBlank;

/** Login con correo y contraseña. "username" es el correo del usuario. */
public record LoginRequest(
    @NotBlank(message = "El correo es obligatorio.")
    String username,

    @NotBlank(message = "La contraseña es obligatoria.")
    String password
) {}
