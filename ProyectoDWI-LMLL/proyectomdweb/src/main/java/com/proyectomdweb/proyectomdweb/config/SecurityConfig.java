package com.proyectomdweb.proyectomdweb.config;

import com.proyectomdweb.proyectomdweb.service.CustomUserDetailsService;
import com.proyectomdweb.proyectomdweb.service.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;
import org.springframework.web.util.ServletRequestPathUtils;

/**
 * Seguridad de la tienda: la SPA Angular es pública y la API REST es stateless con JWT.
 *
 * - Autenticación: POST /api/auth/login (o /api/auth/google) devuelve un JWT que la SPA
 *   envía en "Authorization: Bearer <token>". No hay sesión, cookies ni formularios,
 *   por eso CSRF está desactivado (el navegador nunca adjunta el token por su cuenta).
 * - Sin token válido en una ruta protegida: 401 JSON. Con token pero sin el rol: 403 JSON.
 * - CORS solo para desarrollo con ng serve (app.cors.allowed-origins, ver CorsConfig).
 *
 * Matriz de roles (ADMIN puede todo):
 *   VENDEDOR    productos (crear/editar), pedidos (ver y cambiar estado), dashboard, reclamaciones
 *   ALMACENERO  inventario (ver y reabastecer stock), ver pedidos para alistarlos
 *   REPARTIDOR  ver pedidos, marcarlos ENVIADO y confirmar la entrega con el PIN del cliente
 *   CLIENTE     (cualquier usuario autenticado) comprar, sus pedidos, comprobantes, favoritos, reseñas
 * El detalle por endpoint está en ProyectoDWI-LMLL/docs/API.md.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private static final String ADMIN = "ADMIN";
    private static final String VENDEDOR = "VENDEDOR";
    private static final String ALMACENERO = "ALMACENERO";
    private static final String REPARTIDOR = "REPARTIDOR";

    private final JwtService jwtService;
    private final CustomUserDetailsService customUserDetailsService;
    private final JsonErrorWriter jsonErrorWriter;
    private final ApplicationContext applicationContext;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(Customizer.withDefaults())
            .formLogin(AbstractHttpConfigurer::disable)
            .httpBasic(AbstractHttpConfigurer::disable)
            .logout(AbstractHttpConfigurer::disable)
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                // Preflight CORS de ng serve
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                // Ruta /api/... que no existe: se deja pasar para que responda 404 JSON (no 401)
                .requestMatchers(rutaApiInexistente()).permitAll()

                //-- AUTENTICACIÓN --//
                .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/registro",
                        "/api/auth/google", "/api/auth/logout").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/google/config").permitAll()

                //-- TIENDA PÚBLICA: catálogo, cotización del carrito, seguimiento, reclamaciones --//
                .requestMatchers(HttpMethod.GET,
                        "/api/productos", "/api/productos/**",
                        "/api/categorias", "/api/categorias/**",
                        "/api/resenas/producto/**",
                        "/api/recomendaciones/**",
                        "/api/cupones/validar",
                        "/api/envio/**",
                        "/api/tipo-cambio", "/api/tipo-cambio/**",
                        "/api/consulta/**",
                        "/api/pagos/config",
                        "/api/seguimiento/**",
                        "/api/reclamaciones/*",
                        "/api/estado").permitAll()
                .requestMatchers(HttpMethod.POST,
                        "/api/checkout/cotizar",
                        "/api/tallas/recomendar",
                        "/api/reclamaciones").permitAll()

                //-- ADMINISTRACIÓN (todas las rutas /api/admin/** exigen rol de personal) --//
                .requestMatchers("/api/admin/ingresos/**", "/api/admin/ingresos").hasRole(ADMIN)
                .requestMatchers("/api/admin/dashboard").hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers(HttpMethod.POST, "/api/admin/inventario/**").hasAnyRole(ADMIN, ALMACENERO)
                .requestMatchers(HttpMethod.GET, "/api/admin/inventario", "/api/admin/inventario/**")
                        .hasAnyRole(ADMIN, VENDEDOR, ALMACENERO)
                .requestMatchers(HttpMethod.POST, "/api/admin/pedidos/*/entregar")
                        .hasAnyRole(ADMIN, VENDEDOR, REPARTIDOR)
                // El servicio limita qué estado puede poner cada rol (REPARTIDOR solo ENVIADO)
                .requestMatchers(HttpMethod.PATCH, "/api/admin/pedidos/*/estado")
                        .hasAnyRole(ADMIN, VENDEDOR, REPARTIDOR)
                .requestMatchers(HttpMethod.GET, "/api/admin/pedidos", "/api/admin/pedidos/**")
                        .hasAnyRole(ADMIN, VENDEDOR, ALMACENERO, REPARTIDOR)
                .requestMatchers("/api/admin/reclamaciones", "/api/admin/reclamaciones/**")
                        .hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers("/api/admin/**").hasRole(ADMIN)

                //-- CATÁLOGO: escritura (la lectura es pública, arriba) --//
                .requestMatchers(HttpMethod.DELETE, "/api/productos/**").hasRole(ADMIN)
                .requestMatchers(HttpMethod.POST, "/api/productos", "/api/productos/**").hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers(HttpMethod.PUT, "/api/productos/**").hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers(HttpMethod.PATCH, "/api/productos/**").hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers(HttpMethod.GET, "/api/cupones").hasAnyRole(ADMIN, VENDEDOR)
                .requestMatchers(HttpMethod.POST, "/api/cupones").hasRole(ADMIN)

                //-- ACTUATOR: salud pública, métricas solo ADMIN --//
                .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                .requestMatchers("/actuator/**").hasRole(ADMIN)

                //-- RESTO DE LA API (checkout, mis pedidos, comprobantes, favoritos, reseñas, /me): con sesión --//
                .requestMatchers("/api/**").authenticated()

                //-- SPA ANGULAR Y ARCHIVOS ESTÁTICOS: públicos --//
                .anyRequest().permitAll()
            )
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint((request, response, ex) -> jsonErrorWriter.escribir(
                        request, response, HttpStatus.UNAUTHORIZED,
                        "Debes iniciar sesión (token Bearer ausente, inválido o vencido)."))
                .accessDeniedHandler((request, response, ex) -> jsonErrorWriter.escribir(
                        request, response, HttpStatus.FORBIDDEN,
                        "Tu rol no tiene permiso para acceder a este recurso."))
            )
            .addFilterBefore(new JwtAuthenticationFilter(jwtService, customUserDetailsService),
                    UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * true cuando la petición es /api/... y ningún @RestController la atiende.
     * Así un cliente sin token recibe 404 (ruta inexistente) en lugar de 401.
     * Si la ruta existe pero el método no (ej. DELETE a una ruta GET), la decide la regla normal.
     */
    private RequestMatcher rutaApiInexistente() {
        return request -> {
            if (!request.getRequestURI().startsWith(request.getContextPath() + "/api/")) {
                return false;
            }
            Object rutaPrevia = request.getAttribute(ServletRequestPathUtils.PATH_ATTRIBUTE);
            try {
                ServletRequestPathUtils.parseAndCache(request);
                RequestMappingHandlerMapping mapeo = applicationContext.getBean(
                        "requestMappingHandlerMapping", RequestMappingHandlerMapping.class);
                return mapeo.getHandler(request) == null;
            } catch (Exception e) {
                return false;
            } finally {
                if (rutaPrevia != null) {
                    request.setAttribute(ServletRequestPathUtils.PATH_ATTRIBUTE, rutaPrevia);
                } else {
                    ServletRequestPathUtils.clearParsedRequestPath(request);
                }
            }
        };
    }

    @Bean
    public DaoAuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider(customUserDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
