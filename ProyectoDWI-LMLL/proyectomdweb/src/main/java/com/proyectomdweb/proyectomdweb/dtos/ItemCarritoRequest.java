package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * Una línea del carrito tal como la envía la SPA: SOLO la variante (ProductoDetalle.id, el "id"
 * de cada elemento de producto.variantes) y la cantidad. El precio NUNCA se toma del cliente:
 * el backend lo lee de la base de datos.
 */
public record ItemCarritoRequest(
        @NotNull(message = "Cada ítem debe indicar varianteId.")
        Long varianteId,

        @NotNull(message = "Cada ítem debe indicar la cantidad.")
        @Min(value = 1, message = "La cantidad mínima por prenda es 1.")
        @Max(value = 20, message = "La cantidad máxima por prenda es 20.")
        Integer cantidad
) {}
