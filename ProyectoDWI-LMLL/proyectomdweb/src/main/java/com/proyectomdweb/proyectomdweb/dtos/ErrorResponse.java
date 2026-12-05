package com.proyectomdweb.proyectomdweb.dtos;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * Formato ÚNICO de error de toda la API (lo usan RestExceptionHandler, el filtro JWT,
 * los manejadores 401/403 de Spring Security y el límite de peticiones).
 *
 * Ejemplo:
 * { "timestamp": "2026-12-03T21:15:00", "status": 404, "error": "No encontrado",
 *   "message": "Producto no encontrado con ID: 99", "path": "/api/productos/99" }
 *
 * "errores" solo aparece en errores de validación (campo -> mensaje).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
        LocalDateTime timestamp,
        int status,
        String error,
        String message,
        String path,
        Map<String, String> errores
) {
    public ErrorResponse(int status, String error, String message, String path) {
        this(LocalDateTime.now(), status, error, message, path, null);
    }

    public ErrorResponse(int status, String error, String message, String path, Map<String, String> errores) {
        this(LocalDateTime.now(), status, error, message, path, errores);
    }
}
