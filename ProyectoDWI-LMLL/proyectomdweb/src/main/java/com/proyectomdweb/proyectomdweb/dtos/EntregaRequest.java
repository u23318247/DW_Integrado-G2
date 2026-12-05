package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** PIN que el cliente entrega al repartidor (POST /api/admin/pedidos/{id}/entregar). */
public record EntregaRequest(
        @NotBlank(message = "El PIN de entrega es obligatorio.")
        @Pattern(regexp = "^[0-9]{4}$", message = "El PIN de entrega tiene 4 dígitos.")
        String pin
) {}
