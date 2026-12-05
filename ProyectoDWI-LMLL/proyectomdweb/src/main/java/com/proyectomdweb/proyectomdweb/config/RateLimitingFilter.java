package com.proyectomdweb.proyectomdweb.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Límite de peticiones por IP (token bucket) en los endpoints sensibles a fuerza bruta o abuso:
 * login, registro, login con Google, confirmación de compra y consultas DNI/RUC.
 * No limita /api/auth/me ni el catálogo, que la SPA consulta en cada navegación.
 * Al superar el límite responde 429 con el formato de error uniforme.
 * Límite configurable: app.rate-limit.peticiones-por-minuto (por defecto 25).
 */
@Component
@Order(1)
@Slf4j
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final long VENTANA_MILLIS = 60_000L;

    private final int maxPeticiones;
    private final JsonErrorWriter jsonErrorWriter;
    private final Map<String, TokenBucket> buckets = new ConcurrentHashMap<>();

    public RateLimitingFilter(@Value("${app.rate-limit.peticiones-por-minuto:25}") int maxPeticiones,
                              JsonErrorWriter jsonErrorWriter) {
        this.maxPeticiones = maxPeticiones;
        this.jsonErrorWriter = jsonErrorWriter;
    }

    private final class TokenBucket {
        private double tokens = maxPeticiones;
        private long lastRefillMs = Instant.now().toEpochMilli();

        synchronized boolean tryConsume() {
            long now = Instant.now().toEpochMilli();
            long elapsed = now - lastRefillMs;
            if (elapsed > 0) {
                double refill = (elapsed / (double) VENTANA_MILLIS) * maxPeticiones;
                tokens = Math.min(maxPeticiones, tokens + refill);
                lastRefillMs = now;
            }
            if (tokens >= 1.0) {
                tokens -= 1.0;
                return true;
            }
            return false;
        }
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        boolean esPost = "POST".equalsIgnoreCase(request.getMethod());
        boolean sensible = (esPost && (path.equals("/api/auth/login")
                        || path.equals("/api/auth/registro")
                        || path.equals("/api/auth/google")
                        || path.equals("/api/checkout")))
                || path.startsWith("/api/consulta/");
        return !sensible;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String clientIp = getClientIP(request);
        TokenBucket bucket = buckets.computeIfAbsent(clientIp, k -> new TokenBucket());

        if (!bucket.tryConsume()) {
            log.warn("[RATE-LIMIT] IP {} excedió el límite de peticiones en {}", clientIp, request.getRequestURI());
            jsonErrorWriter.escribir(request, response, HttpStatus.TOO_MANY_REQUESTS,
                    "Superaste el límite de " + maxPeticiones + " solicitudes por minuto. Espera un momento y reintenta.");
            return;
        }
        filterChain.doFilter(request, response);
    }

    private String getClientIP(HttpServletRequest request) {
        String xf = request.getHeader("X-Forwarded-For");
        if (xf != null && !xf.isBlank()) {
            return xf.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
