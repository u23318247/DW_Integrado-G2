package com.proyectomdweb.proyectomdweb.controller.api;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.proyectomdweb.proyectomdweb.exception.RestExceptionHandler;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.GoogleAuthService;
import com.proyectomdweb.proyectomdweb.service.JwtService;
import com.proyectomdweb.proyectomdweb.service.UsuarioService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class ApiAuthControllerTest {

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private JwtService jwtService;
    @Mock
    private UsuarioService usuarioService;
    @Mock
    private GoogleAuthService googleAuthService;

    @InjectMocks
    private ApiAuthController apiAuthController;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();
        mockMvc = MockMvcBuilders
                .standaloneSetup(apiAuthController)
                .setControllerAdvice(new RestExceptionHandler())
                .build();
    }

    private static Usuario usuario(Long id, String nombre, String email, String rol) {
        Usuario u = new Usuario();
        u.setId(id);
        u.setNombre(nombre);
        u.setEmail(email);
        u.setRol(rol);
        return u;
    }

    @Test
    @DisplayName("GET /api/auth/google/config retorna configuración pública")
    void debeRetornarConfigGoogle() throws Exception {
        when(googleAuthService.isConfigured()).thenReturn(true);
        when(googleAuthService.getClientId()).thenReturn("test-client-id.apps.googleusercontent.com");

        mockMvc.perform(get("/api/auth/google/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.clientId").value("test-client-id.apps.googleusercontent.com"));
    }

    @Test
    @DisplayName("POST /api/auth/login devuelve el JWT y los datos del usuario (sin cookie: la API es stateless)")
    void debeHacerLogin() throws Exception {
        Usuario admin = usuario(1L, "Admin General", "admin@email.com", "ROLE_ADMIN");
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class))).thenReturn(null);
        when(usuarioService.obtenerUsuarioEntidadPorEmail("admin@email.com")).thenReturn(admin);
        when(jwtService.generarToken(admin)).thenReturn("jwt-admin");
        when(jwtService.getExpirationMs()).thenReturn(1800000L);

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", "admin@email.com", "password", "admin123"))))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.token").value("jwt-admin"))
                .andExpect(jsonPath("$.tipo").value("Bearer"))
                .andExpect(jsonPath("$.username").value("admin@email.com"))
                .andExpect(jsonPath("$.nombre").value("Admin General"))
                .andExpect(jsonPath("$.rol").value("ROLE_ADMIN"))
                .andExpect(jsonPath("$.expiraEnMs").value(1800000));
    }

    @Test
    @DisplayName("POST /api/auth/login con clave incorrecta responde 401 con el error uniforme")
    void debeRechazarCredencialesIncorrectas() throws Exception {
        when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
                .thenThrow(new BadCredentialsException("Bad credentials"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("username", "admin@email.com", "password", "mala"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("No autenticado"))
                .andExpect(jsonPath("$.message").value("Correo o contraseña incorrectos."))
                .andExpect(jsonPath("$.timestamp").exists());
    }

    @Test
    @DisplayName("POST /api/auth/registro con correo existente responde 409")
    void debeRechazarCorreoDuplicado() throws Exception {
        when(usuarioService.existePorEmail("ya@existe.com")).thenReturn(true);

        mockMvc.perform(post("/api/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "nombre", "Ya Existe", "email", "Ya@Existe.com", "password", "secreto1"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
    }

    @Test
    @DisplayName("POST /api/auth/registro valida los campos con mensajes en español")
    void debeValidarRegistro() throws Exception {
        mockMvc.perform(post("/api/auth/registro")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("nombre", "", "email", "malo", "password", "1"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errores.email").value("El formato del correo no es válido."))
                .andExpect(jsonPath("$.errores.nombre").value("El nombre es obligatorio."));
    }

    @Test
    @DisplayName("POST /api/auth/google autentica usuario válido y emite JWT")
    void debeAutenticarConGoogle() throws Exception {
        var googleInfo = new GoogleAuthService.GoogleUserInfo(
                "sub-1",
                "cliente.google@gmail.com",
                "Cliente Google",
                "https://lh3.googleusercontent.com/avatar.png"
        );
        Usuario usuario = usuario(15L, "Cliente Google", "cliente.google@gmail.com", "ROLE_CLIENTE");

        when(googleAuthService.verificarIdToken("valid-google-jwt")).thenReturn(googleInfo);
        when(usuarioService.obtenerOCrearUsuarioGoogle("cliente.google@gmail.com", "Cliente Google")).thenReturn(usuario);
        when(jwtService.generarToken(usuario)).thenReturn("app-jwt-token");
        when(jwtService.getExpirationMs()).thenReturn(1800000L);

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "valid-google-jwt"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("app-jwt-token"))
                .andExpect(jsonPath("$.nombre").value("Cliente Google"))
                .andExpect(jsonPath("$.email").value("cliente.google@gmail.com"))
                .andExpect(jsonPath("$.avatar").value("https://lh3.googleusercontent.com/avatar.png"))
                .andExpect(jsonPath("$.roles[0]").value("ROLE_CLIENTE"));
    }

    @Test
    @DisplayName("POST /api/auth/google retorna 401 cuando el token de Google es inválido")
    void debeRetornar401SiTokenGoogleEsInvalido() throws Exception {
        when(googleAuthService.verificarIdToken("bad-token"))
                .thenThrow(new IllegalArgumentException("Token de Google inválido"));

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "bad-token"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Token de Google inválido"));
    }

    @Test
    @DisplayName("POST /api/auth/google retorna 503 si GOOGLE_CLIENT_ID no está configurado")
    void debeRetornar503SiNoConfigurado() throws Exception {
        when(googleAuthService.verificarIdToken("some-token"))
                .thenThrow(new IllegalStateException("Google OAuth no configurado"));

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "some-token"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message").value("Google OAuth no configurado"));
    }
}
