package com.proyectomdweb.proyectomdweb.service;

import io.jsonwebtoken.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.stereotype.Service;

import java.math.BigInteger;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.security.Key;
import java.security.KeyFactory;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

@Slf4j
@Service
public class GoogleAuthService {

    private static final String GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
    private static final Set<String> VALID_ISSUERS = Set.of("https://accounts.google.com", "accounts.google.com");
    private static final Duration CACHE_TTL = Duration.ofHours(1);
    private static final Duration MIN_REFRESH_INTERVAL = Duration.ofSeconds(10);

    private final String googleClientId;
    private final Supplier<Map<String, RSAPublicKey>> jwksFetcher;

    private volatile Map<String, RSAPublicKey> cachedKeys = Map.of();
    private volatile Instant lastFetch = Instant.EPOCH;

    @Autowired
    public GoogleAuthService(@Value("${google.client-id:}") String googleClientId) {
        this(googleClientId, GoogleAuthService::fetchGooglePublicKeys);
    }

    GoogleAuthService(String googleClientId, Supplier<Map<String, RSAPublicKey>> jwksFetcher) {
        this.googleClientId = googleClientId != null ? googleClientId.trim() : "";
        this.jwksFetcher = jwksFetcher;
    }

    public boolean isConfigured() {
        return !googleClientId.isBlank();
    }

    public String getClientId() {
        return googleClientId;
    }

    public GoogleUserInfo verificarIdToken(String idToken) {
        if (!isConfigured()) {
            throw new IllegalStateException("El inicio de sesión con Google no está configurado (falta GOOGLE_CLIENT_ID).");
        }
        if (idToken == null || idToken.isBlank()) {
            throw new IllegalArgumentException("El token de Google está vacío.");
        }

        Claims claims;
        try {
            claims = Jwts.parserBuilder()
                    .setSigningKeyResolver(new SigningKeyResolverAdapter() {
                        @Override
                        public Key resolveSigningKey(JwsHeader header, Claims c) {
                            if (!"RS256".equalsIgnoreCase(header.getAlgorithm())) {
                                throw new JwtException("Algoritmo JWT de Google no soportado: " + header.getAlgorithm());
                            }
                            String kid = header.getKeyId();
                            if (kid == null || kid.isBlank()) {
                                throw new JwtException("El token de Google no incluye key id (kid).");
                            }
                            return obtenerClavePublica(kid);
                        }
                    })
                    .build()
                    .parseClaimsJws(idToken.trim())
                    .getBody();
        } catch (JwtException | IllegalArgumentException e) {
            throw new IllegalArgumentException("Token de Google inválido o expirado: " + e.getMessage(), e);
        }

        String issuer = claims.getIssuer();
        if (issuer == null || !VALID_ISSUERS.contains(issuer)) {
            throw new IllegalArgumentException("Emisor (iss) de Google inválido: " + issuer);
        }

        if (!audienciaValida(claims.get("aud"))) {
            throw new IllegalArgumentException("El token de Google no corresponde al Client ID configurado.");
        }

        Object emailVerifiedObj = claims.get("email_verified");
        boolean emailVerificado = Boolean.TRUE.equals(emailVerifiedObj)
                || "true".equalsIgnoreCase(String.valueOf(emailVerifiedObj));
        if (!emailVerificado) {
            throw new IllegalArgumentException("El correo de Google no está verificado.");
        }

        String email = claims.get("email", String.class);
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("El token de Google no contiene un correo electrónico.");
        }

        String nombre = claims.get("name", String.class);
        String picture = claims.get("picture", String.class);
        String subject = claims.getSubject();

        return new GoogleUserInfo(subject, email.trim().toLowerCase(), nombre, picture);
    }

    private boolean audienciaValida(Object audClaim) {
        if (audClaim instanceof String audStr) {
            return googleClientId.equals(audStr);
        }
        if (audClaim instanceof Collection<?> audList) {
            return audList.stream().anyMatch(item -> googleClientId.equals(String.valueOf(item)));
        }
        return false;
    }

    private RSAPublicKey obtenerClavePublica(String kid) {
        Instant now = Instant.now();
        Map<String, RSAPublicKey> keys = this.cachedKeys;
        RSAPublicKey key = keys.get(kid);

        boolean cacheExpirada = lastFetch.plus(CACHE_TTL).isBefore(now);
        boolean puedeRefrescar = lastFetch.plus(MIN_REFRESH_INTERVAL).isBefore(now);

        if ((key == null && puedeRefrescar) || cacheExpirada) {
            synchronized (this) {
                now = Instant.now();
                if (this.cachedKeys.get(kid) == null && lastFetch.plus(MIN_REFRESH_INTERVAL).isBefore(now)
                        || lastFetch.plus(CACHE_TTL).isBefore(now)) {
                    Map<String, RSAPublicKey> nuevas = jwksFetcher.get();
                    if (!nuevas.isEmpty()) {
                        this.cachedKeys = nuevas;
                        this.lastFetch = now;
                    }
                }
                key = this.cachedKeys.get(kid);
            }
        }

        if (key == null) {
            throw new JwtException("No se encontró la clave pública de Google para kid=" + kid);
        }
        return key;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, RSAPublicKey> fetchGooglePublicKeys() {
        try {
            HttpClient client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(5))
                    .build();
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(GOOGLE_CERTS_URL))
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();

            HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new IllegalStateException("Google JWKS respondió con código " + response.statusCode());
            }

            Map<String, Object> parsed = JsonParserFactory.getJsonParser().parseMap(response.body());
            Object keysObj = parsed.get("keys");
            if (!(keysObj instanceof List<?> keysList)) {
                return Map.of();
            }

            Map<String, RSAPublicKey> result = new ConcurrentHashMap<>();
            KeyFactory rsaFactory = KeyFactory.getInstance("RSA");

            for (Object item : keysList) {
                if (!(item instanceof Map<?, ?> jwk)) continue;
                if (!"RSA".equals(jwk.get("kty"))) continue;

                String kid = (String) jwk.get("kid");
                String n = (String) jwk.get("n");
                String e = (String) jwk.get("e");
                if (kid == null || n == null || e == null) continue;

                byte[] modulusBytes = Base64.getUrlDecoder().decode(n);
                byte[] exponentBytes = Base64.getUrlDecoder().decode(e);
                RSAPublicKeySpec spec = new RSAPublicKeySpec(
                        new BigInteger(1, modulusBytes),
                        new BigInteger(1, exponentBytes)
                );
                result.put(kid, (RSAPublicKey) rsaFactory.generatePublic(spec));
            }
            return Collections.unmodifiableMap(result);
        } catch (Exception e) {
            log.error("Error obteniendo claves públicas JWKS de Google: {}", e.getMessage());
            throw new IllegalStateException("No se pudieron obtener las claves públicas de Google.", e);
        }
    }

    public record GoogleUserInfo(String subject, String email, String nombre, String picture) {}
}
