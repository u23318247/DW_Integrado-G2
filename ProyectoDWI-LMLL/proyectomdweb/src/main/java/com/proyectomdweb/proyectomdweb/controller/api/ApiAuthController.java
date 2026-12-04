package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.AuthResponse;
import com.proyectomdweb.proyectomdweb.dtos.GoogleLoginRequest;
import com.proyectomdweb.proyectomdweb.dtos.LoginRequest;
import com.proyectomdweb.proyectomdweb.dtos.UsuarioDTO;
import com.proyectomdweb.proyectomdweb.dtos.UsuarioRegistroDTO;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.GoogleAuthService;
import com.proyectomdweb.proyectomdweb.service.JwtService;
import com.proyectomdweb.proyectomdweb.service.UsuarioService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class ApiAuthController {

    private final AuthenticationManager authenticationManager;
    private final UserDetailsService userDetailsService;
    private final JwtService jwtService;
    private final UsuarioService usuarioService;
    private final GoogleAuthService googleAuthService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest request) {
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(request.username(), request.password())
            );

            UserDetails userDetails = userDetailsService.loadUserByUsername(request.username());
            String token = jwtService.generarToken(userDetails);

            List<String> roles = userDetails.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .toList();

            return ResponseEntity.ok(new AuthResponse(
                    token,
                    userDetails.getUsername(),
                    userDetails.getUsername(),
                    roles
            ));
        } catch (BadCredentialsException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Usuario o contraseña incorrectos"));
        }
    }

    @PostMapping("/registro")
    public ResponseEntity<?> registrar(@Valid @RequestBody UsuarioRegistroDTO dto) {
        if (usuarioService.existePorEmail(dto.getEmail())) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "El correo ya está registrado"));
        }

        UsuarioDTO nuevoUsuario = usuarioService.registrarNuevoUsuario(dto);
        UserDetails userDetails = userDetailsService.loadUserByUsername(nuevoUsuario.getEmail());
        String token = jwtService.generarToken(userDetails);

        List<String> roles = userDetails.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .toList();

        return ResponseEntity.status(HttpStatus.CREATED).body(new AuthResponse(
                token,
                nuevoUsuario.getNombre(),
                nuevoUsuario.getEmail(),
                roles
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<?> obtenerUsuarioActual() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "No autenticado"));
        }

        String email = auth.getName();
        UsuarioDTO dto = usuarioService.obtenerUsuarioDtoPorEmail(email);

        List<String> roles = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .toList();

        return ResponseEntity.ok(Map.of(
                "usuario", dto,
                "roles", roles
        ));
    }

    @GetMapping("/google/config")
    public ResponseEntity<Map<String, Object>> obtenerConfigGoogle() {
        return ResponseEntity.ok(Map.of(
                "enabled", googleAuthService.isConfigured(),
                "clientId", googleAuthService.getClientId()
        ));
    }

    @PostMapping("/google")
    public ResponseEntity<?> loginConGoogle(@Valid @RequestBody GoogleLoginRequest body,
                                            HttpServletRequest request,
                                            HttpServletResponse response) {
        try {
            GoogleAuthService.GoogleUserInfo googleUser = googleAuthService.verificarIdToken(body.credential());
            Usuario usuario = usuarioService.obtenerOCrearUsuarioGoogle(googleUser.email(), googleUser.nombre());
            String token = jwtService.generarToken(usuario);

            agregarCookieJwt(request, response, token, Duration.ofMillis(jwtService.getExpirationMs()));

            List<String> roles = usuario.getAuthorities().stream()
                    .map(GrantedAuthority::getAuthority)
                    .toList();

            return ResponseEntity.ok(new AuthResponse(
                    token,
                    usuario.getNombre(),
                    usuario.getEmail(),
                    roles,
                    googleUser.picture()
            ));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(HttpServletRequest request, HttpServletResponse response) {
        agregarCookieJwt(request, response, "", Duration.ZERO);
        return ResponseEntity.ok(Map.of("mensaje", "Sesión cerrada"));
    }

    private void agregarCookieJwt(HttpServletRequest request, HttpServletResponse response, String valor, Duration duracion) {
        ResponseCookie cookie = ResponseCookie.from("jwt_token", valor)
                .httpOnly(true)
                .secure(request.isSecure())
                .sameSite("Lax")
                .path("/")
                .maxAge(duracion)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
