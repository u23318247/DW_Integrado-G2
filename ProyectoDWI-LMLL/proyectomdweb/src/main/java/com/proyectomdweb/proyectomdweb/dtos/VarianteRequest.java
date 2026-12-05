package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Nueva variante de un producto (POST /api/productos/{id}/variantes).
 * Opcionales: sku (se genera si falta), precioAdicional (0), marca ("LMLL"),
 * descripcion (nombre del producto) e imagenUrl (imagen del producto).
 */
public record VarianteRequest(
        @NotBlank(message = "La talla es obligatoria.")
        @Size(max = 20, message = "La talla admite como máximo 20 caracteres.")
        String talla,

        @NotBlank(message = "El color es obligatorio.")
        @Size(max = 30, message = "El color admite como máximo 30 caracteres.")
        String color,

        @NotNull(message = "El stock es obligatorio.")
        @Min(value = 0, message = "El stock no puede ser negativo.")
        @Max(value = 100000, message = "El stock no puede superar 100000 unidades.")
        Integer stock,

        @DecimalMin(value = "0.00", message = "El precio adicional no puede ser negativo.")
        BigDecimal precioAdicional,

        @Size(max = 20, message = "El SKU admite como máximo 20 caracteres.")
        String sku,

        @Size(max = 40, message = "La marca admite como máximo 40 caracteres.")
        String marca,

        @Size(max = 255, message = "La descripción admite como máximo 255 caracteres.")
        String descripcion,

        @Size(max = 255, message = "La URL de la imagen admite como máximo 255 caracteres.")
        String imagenUrl
) {}
