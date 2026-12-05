package com.proyectomdweb.proyectomdweb.config;

import com.proyectomdweb.proyectomdweb.service.JwtService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Autentica cada petición a /api/** con el JWT de la cabecera
 * "Authorization: Bearer <token>" (la SPA lo agrega con su interceptor).
 *
 * - Sin cabecera: la petición sigue como anónima (las rutas públicas funcionan;
 *   las protegidas responden 401 en JSON desde SecurityConfig).
 * - Token inválido o vencido: también sigue como anónima, nunca lanza error aquí.
 *
 * Ya no se lee la cookie jwt_token: era de las vistas Thymeleaf y obligaba a usar CSRF.
 * No es @Component para que solo se registre dentro de la cadena de Spring Security.
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private static final String PREFIJO_BEARER = "Bearer ";

    private final JwtService jwtService;
    private final UserDetailsService userDetailsService;

    public JwtAuthenticationFilter(JwtService jwtService, UserDetailsService userDetailsService) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        // La SPA y los archivos estáticos son públicos: solo la API y actuator usan JWT
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return !(path.startsWith("/api/") || path.startsWith("/actuator"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        String cabecera = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (cabecera != null && cabecera.startsWith(PREFIJO_BEARER)
                && SecurityContextHolder.getContext().getAuthentication() == null) {
            autenticar(cabecera.substring(PREFIJO_BEARER.length()).trim(), request);
        }
        filterChain.doFilter(request, response);
    }

    private void autenticar(String token, HttpServletRequest request) {
        try {
            String username = jwtService.extraerUsername(token);
            if (username == null) {
                return;
            }
            UserDetails userDetails = userDetailsService.loadUserByUsername(username);
            if (jwtService.esTokenValido(token, userDetails)) {
                UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                        userDetails, null, userDetails.getAuthorities());
                authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authToken);
            }
        } catch (Exception e) {
            // Firma inválida, token vencido o usuario eliminado: se continúa como anónimo
            SecurityContextHolder.clearContext();
        }
    }
}
