package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** Cambio de estado de un pedido desde administración (PATCH /api/admin/pedidos/{id}/estado). */
public record CambioEstadoRequest(
        @NotBlank(message = "El estado es obligatorio.")
        @Pattern(regexp = "PENDIENTE|PAGADO|ENVIADO|ENTREGADO|CANCELADO",
                message = "El estado debe ser PENDIENTE, PAGADO, ENVIADO, ENTREGADO o CANCELADO.")
        String estado
) {}
