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
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Map;

import static org.hamcrest.Matchers.containsString;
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
    private UserDetailsService userDetailsService;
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
    @DisplayName("POST /api/auth/google autentica usuario válido, emite JWT y setea cookie")
    void debeAutenticarConGoogle() throws Exception {
        var googleInfo = new GoogleAuthService.GoogleUserInfo(
                "sub-1",
                "cliente.google@gmail.com",
                "Cliente Google",
                "https://lh3.googleusercontent.com/avatar.png"
        );
        Usuario usuario = new Usuario();
        usuario.setId(15L);
        usuario.setNombre("Cliente Google");
        usuario.setEmail("cliente.google@gmail.com");
        usuario.setRol("ROLE_CLIENTE");

        when(googleAuthService.verificarIdToken("valid-google-jwt")).thenReturn(googleInfo);
        when(usuarioService.obtenerOCrearUsuarioGoogle("cliente.google@gmail.com", "Cliente Google")).thenReturn(usuario);
        when(jwtService.generarToken(usuario)).thenReturn("app-jwt-token");
        when(jwtService.getExpirationMs()).thenReturn(1800000L);

        mockMvc.perform(post("/api/auth/google")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("credential", "valid-google-jwt"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Set-Cookie", containsString("jwt_token=app-jwt-token")))
                .andExpect(jsonPath("$.token").value("app-jwt-token"))
                .andExpect(jsonPath("$.username").value("Cliente Google"))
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
                .andExpect(jsonPath("$.error").value("Token de Google inválido"));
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
                .andExpect(jsonPath("$.error").value("Google OAuth no configurado"));
    }
}
