package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Ingreso de mercadería a una variante (POST /api/admin/inventario/{detalleId}/reabastecer). */
public record ReabastecerRequest(
        @NotNull(message = "La cantidad es obligatoria.")
        @Min(value = 1, message = "La cantidad debe ser al menos 1.")
        @Max(value = 10000, message = "La cantidad no puede superar 10000 unidades por ingreso.")
        Integer cantidad,

        @Size(max = 80, message = "El proveedor admite como máximo 80 caracteres.")
        String proveedor
) {}
