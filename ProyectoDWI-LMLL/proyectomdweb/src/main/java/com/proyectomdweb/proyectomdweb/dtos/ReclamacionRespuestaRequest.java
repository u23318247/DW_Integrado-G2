package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Atención de una reclamación desde administración (PATCH /api/admin/reclamaciones/{id}). */
public record ReclamacionRespuestaRequest(
        @NotBlank(message = "El estado es obligatorio.")
        @Pattern(regexp = "PENDIENTE|EN_REVISION|ATENDIDO", message = "El estado debe ser PENDIENTE, EN_REVISION o ATENDIDO.")
        String estado,

        @Size(max = 3000, message = "La respuesta admite como máximo 3000 caracteres.")
        String respuestaProveedor
) {}
