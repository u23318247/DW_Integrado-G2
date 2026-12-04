package com.proyectomdweb.proyectomdweb.dtos;

import java.util.List;

public record AuthResponse(
    String token,
    String tipo,
    String username,
    String email,
    List<String> roles,
    String avatar
) {
    public AuthResponse(String token, String username, String email, List<String> roles) {
        this(token, "Bearer", username, email, roles, null);
    }

    public AuthResponse(String token, String username, String email, List<String> roles, String avatar) {
        this(token, "Bearer", username, email, roles, avatar);
    }
}
