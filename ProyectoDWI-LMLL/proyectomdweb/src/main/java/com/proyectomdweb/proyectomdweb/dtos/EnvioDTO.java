package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;

/** Costo de envío según distrito y monto de la compra (GET /api/envio/calcular y cotización). */
public record EnvioDTO(
        String distrito,
        String zona,
        BigDecimal costoEnvio,
        BigDecimal envioGratisDesde,
        String tiempoEstimado
) {}
