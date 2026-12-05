package com.proyectomdweb.proyectomdweb.exception;

import com.proyectomdweb.proyectomdweb.dtos.ErrorResponse;
import org.springframework.http.HttpStatus;

import java.util.Map;

/**
 * Construye el ErrorResponse uniforme con el texto en español de cada código HTTP.
 * Lo comparten RestExceptionHandler y los filtros de seguridad (401, 403, 429).
 */
public final class ErrorResponses {

    private ErrorResponses() {
    }

    public static ErrorResponse de(HttpStatus status, String mensaje, String path) {
        return new ErrorResponse(status.value(), titulo(status), mensaje, path);
    }

    public static ErrorResponse deValidacion(String mensaje, String path, Map<String, String> errores) {
        return new ErrorResponse(HttpStatus.BAD_REQUEST.value(), titulo(HttpStatus.BAD_REQUEST), mensaje, path, errores);
    }

    public static String titulo(HttpStatus status) {
        return switch (status) {
            case BAD_REQUEST -> "Solicitud inválida";
            case UNAUTHORIZED -> "No autenticado";
            case PAYMENT_REQUIRED -> "Pago rechazado";
            case FORBIDDEN -> "Acceso denegado";
            case NOT_FOUND -> "No encontrado";
            case METHOD_NOT_ALLOWED -> "Método no permitido";
            case NOT_ACCEPTABLE -> "Formato no aceptable";
            case CONFLICT -> "Conflicto";
            case UNSUPPORTED_MEDIA_TYPE -> "Tipo de contenido no soportado";
            case TOO_MANY_REQUESTS -> "Demasiadas peticiones";
            case SERVICE_UNAVAILABLE -> "Servicio no disponible";
            case INTERNAL_SERVER_ERROR -> "Error interno";
            default -> status.getReasonPhrase();
        };
    }
}
