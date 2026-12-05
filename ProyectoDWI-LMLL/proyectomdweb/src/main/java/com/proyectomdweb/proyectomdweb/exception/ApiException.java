package com.proyectomdweb.proyectomdweb.exception;

import org.springframework.http.HttpStatus;

/**
 * Error de negocio con su código HTTP. RestExceptionHandler lo convierte al formato
 * uniforme { status, error, message, timestamp, path }.
 *
 * Uso: throw ApiException.conflicto("Stock insuficiente para ...");
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;

    public ApiException(HttpStatus status, String mensaje) {
        super(mensaje);
        this.status = status;
    }

    public HttpStatus getStatus() {
        return status;
    }

    /** 400: datos de entrada incorrectos que no detecta Bean Validation. */
    public static ApiException solicitudInvalida(String mensaje) {
        return new ApiException(HttpStatus.BAD_REQUEST, mensaje);
    }

    /** 402: la pasarela rechazó el pago. */
    public static ApiException pagoRechazado(String mensaje) {
        return new ApiException(HttpStatus.PAYMENT_REQUIRED, mensaje);
    }

    /** 403: autenticado, pero el recurso pertenece a otro usuario o el rol no alcanza. */
    public static ApiException prohibido(String mensaje) {
        return new ApiException(HttpStatus.FORBIDDEN, mensaje);
    }

    /** 404: el recurso no existe. */
    public static ApiException noEncontrado(String mensaje) {
        return new ApiException(HttpStatus.NOT_FOUND, mensaje);
    }

    /** 409: la operación choca con el estado actual (stock, estado del pedido, correo repetido...). */
    public static ApiException conflicto(String mensaje) {
        return new ApiException(HttpStatus.CONFLICT, mensaje);
    }
}
