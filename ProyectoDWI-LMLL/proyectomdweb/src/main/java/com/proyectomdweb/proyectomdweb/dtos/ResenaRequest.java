package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Nueva reseña (POST /api/resenas, con sesión). El autor es el nombre del usuario del token. */
public record ResenaRequest(
        @NotNull(message = "Indica el producto (productoId).")
        Long productoId,

        @NotNull(message = "La calificación es obligatoria.")
        @Min(value = 1, message = "La calificación mínima es 1 estrella.")
        @Max(value = 5, message = "La calificación máxima es 5 estrellas.")
        Integer calificacion,

        @NotBlank(message = "El comentario es obligatorio.")
        @Size(max = 500, message = "El comentario admite como máximo 500 caracteres.")
        String comentario
) {}
