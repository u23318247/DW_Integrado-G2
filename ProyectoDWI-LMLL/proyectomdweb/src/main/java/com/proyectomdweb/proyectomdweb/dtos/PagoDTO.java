package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Resultado del cobro devuelto por la pasarela.
 * modo = "SIMULADO" en local: no se mueve dinero real.
 * medio = descripción segura del medio ("VISA **** 1111", "YAPE ***-***-321").
 */
public record PagoDTO(
        String codigoOperacion,
        String estado,
        String metodo,
        String medio,
        BigDecimal monto,
        String moneda,
        String modo,
        LocalDateTime fecha
) {}
