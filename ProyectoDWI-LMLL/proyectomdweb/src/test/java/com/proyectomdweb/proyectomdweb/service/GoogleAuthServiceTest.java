package com.proyectomdweb.proyectomdweb.service;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.util.Date;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class GoogleAuthServiceTest {

    private static final String CLIENT_ID = "1234567890-test.apps.googleusercontent.com";
    private static final String KID = "google-test-kid-1";

    private static RSAPublicKey publicKey;
    private static RSAPrivateKey privateKey;

    @BeforeAll
    static void initKeys() throws Exception {
        KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
        gen.initialize(2048);
        KeyPair pair = gen.generateKeyPair();
        publicKey = (RSAPublicKey) pair.getPublic();
        privateKey = (RSAPrivateKey) pair.getPrivate();
    }

    @Test
    @DisplayName("Debe validar un ID token RS256 válido emitido por Google")
    void debeValidarTokenValido() {
        GoogleAuthService service = new GoogleAuthService(CLIENT_ID, () -> Map.of(KID, publicKey));

        String token = Jwts.builder()
                .setHeaderParam("kid", KID)
                .setIssuer("https://accounts.google.com")
                .setAudience(CLIENT_ID)
                .setSubject("google-sub-123")
                .claim("email", "Usuario.Test@gmail.com")
                .claim("email_verified", true)
                .claim("name", "Usuario Prueba")
                .claim("picture", "https://lh3.googleusercontent.com/a/test")
                .setIssuedAt(new Date())
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(privateKey, SignatureAlgorithm.RS256)
                .compact();

        GoogleAuthService.GoogleUserInfo info = service.verificarIdToken(token);

        assertEquals("google-sub-123", info.subject());
        assertEquals("usuario.test@gmail.com", info.email());
        assertEquals("Usuario Prueba", info.nombre());
        assertEquals("https://lh3.googleusercontent.com/a/test", info.picture());
    }

    @Test
    @DisplayName("Debe rechazar token con audiencia (Client ID) distinta")
    void debeRechazarAudienciaInvalida() {
        GoogleAuthService service = new GoogleAuthService(CLIENT_ID, () -> Map.of(KID, publicKey));

        String token = Jwts.builder()
                .setHeaderParam("kid", KID)
                .setIssuer("https://accounts.google.com")
                .setAudience("otro-client-id.apps.googleusercontent.com")
                .setSubject("google-sub-123")
                .claim("email", "usuario@gmail.com")
                .claim("email_verified", true)
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(privateKey, SignatureAlgorithm.RS256)
                .compact();

        assertThrows(IllegalArgumentException.class, () -> service.verificarIdToken(token));
    }

    @Test
    @DisplayName("Debe rechazar token con email_verified = false")
    void debeRechazarEmailNoVerificado() {
        GoogleAuthService service = new GoogleAuthService(CLIENT_ID, () -> Map.of(KID, publicKey));

        String token = Jwts.builder()
                .setHeaderParam("kid", KID)
                .setIssuer("https://accounts.google.com")
                .setAudience(CLIENT_ID)
                .setSubject("google-sub-123")
                .claim("email", "usuario@gmail.com")
                .claim("email_verified", false)
                .setExpiration(new Date(System.currentTimeMillis() + 60_000))
                .signWith(privateKey, SignatureAlgorithm.RS256)
                .compact();

        assertThrows(IllegalArgumentException.class, () -> service.verificarIdToken(token));
    }

    @Test
    @DisplayName("Debe fallar si GOOGLE_CLIENT_ID no está configurado")
    void debeFallarSiNoEstaConfigurado() {
        GoogleAuthService service = new GoogleAuthService("", () -> Map.of(KID, publicKey));
        assertFalse(service.isConfigured());
        assertThrows(IllegalStateException.class, () -> service.verificarIdToken("cualquier-token"));
    }
}
