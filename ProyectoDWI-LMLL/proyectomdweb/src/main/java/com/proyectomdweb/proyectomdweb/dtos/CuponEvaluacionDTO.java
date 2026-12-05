package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;

/**
 * Resultado de evaluar un cupón sobre un subtotal (GET /api/cupones/validar y cotización del checkout).
 * Si valido=false, "mensaje" explica el motivo y los montos vienen en null.
 */
public record CuponEvaluacionDTO(
        boolean valido,
        String codigo,
        BigDecimal porcentajeDescuento,
        BigDecimal descuento,
        BigDecimal totalConDescuento,
        String mensaje
) {
    public static CuponEvaluacionDTO invalido(String codigo, String mensaje) {
        return new CuponEvaluacionDTO(false, codigo, null, null, null, mensaje);
    }
}
