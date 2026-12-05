package com.proyectomdweb.proyectomdweb.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * Sirve la SPA Angular desde Spring Boot (una sola tienda en http://localhost:8080).
 *
 * El build de Angular se copia a src/main/resources/static/angular/ y se publica en la raíz:
 *   /main.js, /chunk-XXXX.js, /styles.css, /favicon.ico  -> static/angular/
 *   /img/...                                              -> static/img/
 * Orden de búsqueda: spring.web.resources.static-locations (primero static/angular/).
 *
 * Fallback de la SPA: una ruta SIN extensión que no es de la API (/productos, /producto/5,
 * /auth/login, /admin/pedidos...) devuelve index.html y el router de Angular la resuelve.
 * Un archivo inexistente con extensión (/noexiste.js) y cualquier /api/... sin controlador
 * terminan en 404 JSON (RestExceptionHandler), nunca en index.html.
 * La raíz "/" la atiende SpaController.
 */
@Configuration
public class SpaWebConfig implements WebMvcConfigurer {

    /** index.html de la SPA dentro del classpath (lo usa también SpaController para "/"). */
    public static final String INDEX_SPA = "static/angular/index.html";

    private final String[] ubicaciones;

    public SpaWebConfig(@Value("${spring.web.resources.static-locations:classpath:/static/angular/,classpath:/static/}")
                        String[] ubicaciones) {
        this.ubicaciones = ubicaciones;
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations(ubicaciones)
                // no-cache = el navegador revalida (ETag/Last-Modified): tras un nuevo build no queda un main.js viejo
                .setCacheControl(CacheControl.noCache())
                // Sin caché de resolución: las rutas de la SPA son ilimitadas (/producto/1, /producto/2...)
                .resourceChain(false)
                .addResolver(new SpaFallbackResolver());
    }

    /** Devuelve el archivo pedido si existe; si es una ruta de la SPA, el index.html de esa ubicación. */
    static class SpaFallbackResolver extends PathResourceResolver {

        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            Resource solicitado = super.getResource(resourcePath, location);
            if (solicitado != null) {
                return solicitado;
            }
            if (!esRutaDeLaSpa(resourcePath)) {
                return null;
            }
            Resource index = location.createRelative("index.html");
            return (index.exists() && index.isReadable()) ? index : null;
        }

        static boolean esRutaDeLaSpa(String resourcePath) {
            String ruta = resourcePath.startsWith("/") ? resourcePath.substring(1) : resourcePath;
            if (ruta.equals("api") || ruta.startsWith("api/") || ruta.startsWith("actuator")) {
                return false;
            }
            String ultimoSegmento = ruta.substring(ruta.lastIndexOf('/') + 1);
            return !ultimoSegmento.contains(".");
        }
    }
}
