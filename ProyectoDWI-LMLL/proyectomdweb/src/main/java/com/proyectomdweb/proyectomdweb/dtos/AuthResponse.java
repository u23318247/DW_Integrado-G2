package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import org.springframework.security.core.GrantedAuthority;

import java.util.List;

/**
 * Respuesta de login, registro y login con Google.
 * La SPA guarda "token" y lo envía como "Authorization: Bearer <token>".
 *
 * - username: identificador de login (el email).
 * - nombre:   nombre visible del usuario.
 * - rol:      rol principal (ROLE_ADMIN, ROLE_VENDEDOR, ROLE_ALMACENERO, ROLE_REPARTIDOR, ROLE_CLIENTE).
 * - roles:    todas las autoridades (incluye ROLE_USER).
 * - expiraEnMs: vigencia del token en milisegundos (30 min por defecto).
 */
public record AuthResponse(
    String token,
    String tipo,
    Long id,
    String username,
    String nombre,
    String email,
    String rol,
    List<String> roles,
    String avatar,
    long expiraEnMs
) {
    public static AuthResponse de(String token, Usuario usuario, String avatar, long expiraEnMs) {
        List<String> roles = usuario.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .toList();
        return new AuthResponse(
                token,
                "Bearer",
                usuario.getId(),
                usuario.getEmail(),
                usuario.getNombre(),
                usuario.getEmail(),
                Rol.desdeTexto(usuario.getRol()).name(),
                roles,
                avatar,
                expiraEnMs
        );
    }
}
