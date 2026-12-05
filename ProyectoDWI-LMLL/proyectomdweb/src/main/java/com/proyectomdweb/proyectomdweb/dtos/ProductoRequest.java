package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** Alta/edición de producto (POST y PUT /api/productos). Las variantes se agregan aparte. */
public record ProductoRequest(
        @NotBlank(message = "El nombre es obligatorio.")
        @Size(max = 120, message = "El nombre admite como máximo 120 caracteres.")
        String nombre,

        @NotBlank(message = "El género es obligatorio.")
        @Pattern(regexp = "Hombre|Mujer|Unisex", message = "El género debe ser Hombre, Mujer o Unisex.")
        String genero,

        @NotNull(message = "El precio es obligatorio.")
        @Positive(message = "El precio debe ser mayor que cero.")
        @DecimalMax(value = "99999.99", message = "El precio no puede superar S/ 99,999.99.")
        BigDecimal precioBase,

        @NotNull(message = "La disponibilidad es obligatoria.")
        Boolean disponibilidad,

        @NotNull(message = "La categoría es obligatoria.")
        Long categoriaId,

        @Size(max = 255, message = "La URL de la imagen admite como máximo 255 caracteres.")
        String imagenUrl
) {}
