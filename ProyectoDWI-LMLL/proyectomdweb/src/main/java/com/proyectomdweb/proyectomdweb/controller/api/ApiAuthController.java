package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.AuthResponse;
import com.proyectomdweb.proyectomdweb.dtos.GoogleLoginRequest;
import com.proyectomdweb.proyectomdweb.dtos.LoginRequest;
import com.proyectomdweb.proyectomdweb.dtos.UsuarioRegistroDTO;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.GoogleAuthService;
import com.proyectomdweb.proyectomdweb.service.JwtService;
import com.proyectomdweb.proyectomdweb.service.UsuarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Autenticación stateless con JWT. Ver docs/API.md, sección "Autenticación".
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class ApiAuthController {

    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final UsuarioService usuarioService;
    private final GoogleAuthService googleAuthService;

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        String email = request.username().trim();
        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(email, request.password()));
        } catch (AuthenticationException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Correo o contraseña incorrectos.");
        }
        Usuario usuario = usuarioService.obtenerUsuarioEntidadPorEmail(email);
        return AuthResponse.de(jwtService.generarToken(usuario), usuario, null, jwtService.getExpirationMs());
    }

    @PostMapping("/registro")
    public ResponseEntity<AuthResponse> registrar(@Valid @RequestBody UsuarioRegistroDTO dto) {
        dto.setEmail(dto.getEmail().trim().toLowerCase(Locale.ROOT));
        if (usuarioService.existePorEmail(dto.getEmail())) {
            throw ApiException.conflicto("El correo " + dto.getEmail() + " ya está registrado. Inicia sesión.");
        }
        usuarioService.registrarNuevoUsuario(dto);
        Usuario usuario = usuarioService.obtenerUsuarioEntidadPorEmail(dto.getEmail());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(AuthResponse.de(jwtService.generarToken(usuario), usuario, null, jwtService.getExpirationMs()));
    }

    /** Datos del usuario del token (la SPA lo usa para prellenar el checkout y el perfil). */
    @GetMapping("/me")
    public Map<String, Object> obtenerUsuarioActual(@AuthenticationPrincipal Usuario principal) {
        if (principal == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Debes iniciar sesión.");
        }
        List<String> roles = principal.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList();
        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("usuario", usuarioService.obtenerUsuarioDtoPorEmail(principal.getEmail()));
        respuesta.put("rol", Rol.desdeTexto(principal.getRol()).name());
        respuesta.put("roles", roles);
        return respuesta;
    }

    @GetMapping("/google/config")
    public Map<String, Object> obtenerConfigGoogle() {
        return Map.of(
                "enabled", googleAuthService.isConfigured(),
                "clientId", googleAuthService.getClientId()
        );
    }

    @PostMapping("/google")
    public AuthResponse loginConGoogle(@Valid @RequestBody GoogleLoginRequest body) {
        try {
            GoogleAuthService.GoogleUserInfo googleUser = googleAuthService.verificarIdToken(body.credential());
            Usuario usuario = usuarioService.obtenerOCrearUsuarioGoogle(googleUser.email(), googleUser.nombre());
            return AuthResponse.de(jwtService.generarToken(usuario), usuario, googleUser.picture(),
                    jwtService.getExpirationMs());
        } catch (IllegalStateException e) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, e.getMessage());
        } catch (IllegalArgumentException e) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, e.getMessage());
        }
    }

    /**
     * El JWT es stateless: cerrar sesión = la SPA borra el token guardado.
     * Se mantiene el endpoint para que el frontend tenga una llamada explícita.
     */
    @PostMapping("/logout")
    public Map<String, String> logout() {
        return Map.of("mensaje", "Sesión cerrada. Elimina el token guardado en el navegador.");
    }
}
