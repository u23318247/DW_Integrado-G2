package com.proyectomdweb.proyectomdweb.controller;

import com.proyectomdweb.proyectomdweb.config.SpaWebConfig;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Página de inicio de la tienda: "/" devuelve el index.html de la SPA Angular.
 * El resto de rutas de la SPA (/productos, /carrito, /admin/...) las resuelve SpaWebConfig.
 * Ya no hay vistas Thymeleaf: Spring es API REST + seguridad + servidor de la SPA.
 */
@Controller
public class SpaController {

    @GetMapping("/")
    public ResponseEntity<Resource> inicio() {
        Resource index = new ClassPathResource(SpaWebConfig.INDEX_SPA);
        if (!index.exists()) {
            throw ApiException.noEncontrado(
                    "No se encontró el build de Angular en static/angular/ (ejecuta el build del frontend).");
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noCache())
                .contentType(new MediaType(MediaType.TEXT_HTML, java.nio.charset.StandardCharsets.UTF_8))
                .body(index);
    }
}
