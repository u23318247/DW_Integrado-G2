package com.proyectomdweb.proyectomdweb.dtos;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Seguimiento PÚBLICO de un pedido (GET /api/seguimiento/{codigo}).
 * Solo datos no sensibles: sin dirección, teléfono, PIN ni montos; el nombre va abreviado ("Antonela J.").
 */
public record SeguimientoDTO(
        String codigoSeguimiento,
        String estado,
        String estadoDescripcion,
        String mensaje,
        LocalDateTime fechaCompra,
        String cliente,
        List<PasoPedidoDTO> pasos
) {}
