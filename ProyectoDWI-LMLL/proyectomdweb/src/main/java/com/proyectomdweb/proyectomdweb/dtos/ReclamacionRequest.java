package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Registro en el Libro de Reclamaciones virtual (POST /api/reclamaciones, público).
 * Ley N.° 29571 (Código de Protección y Defensa del Consumidor) y D.S. 011-2011-PCM.
 */
public record ReclamacionRequest(
        @NotBlank(message = "Indica si es RECLAMO o QUEJA.")
        @Pattern(regexp = "RECLAMO|QUEJA", message = "El tipo debe ser RECLAMO o QUEJA.")
        String tipo,

        @NotBlank(message = "El tipo de documento es obligatorio.")
        @Pattern(regexp = "DNI|CE|RUC|PASAPORTE", message = "El tipo de documento debe ser DNI, CE, RUC o PASAPORTE.")
        String tipoDocumento,

        @NotBlank(message = "El número de documento es obligatorio.")
        @Pattern(regexp = "^[A-Za-z0-9]{8,12}$", message = "El número de documento debe tener de 8 a 12 letras o dígitos.")
        String numeroDocumento,

        @NotBlank(message = "Los nombres y apellidos son obligatorios.")
        @Size(max = 150, message = "Los nombres y apellidos admiten como máximo 150 caracteres.")
        String nombresApellidos,

        @NotBlank(message = "El correo es obligatorio.")
        @Email(message = "El formato del correo no es válido.")
        @Size(max = 100, message = "El correo admite como máximo 100 caracteres.")
        String email,

        @Size(max = 20, message = "El teléfono admite como máximo 20 caracteres.")
        String telefono,

        @Size(max = 200, message = "La dirección admite como máximo 200 caracteres.")
        String direccion,

        @NotBlank(message = "Indica si el reclamo es sobre un PRODUCTO o un SERVICIO.")
        @Pattern(regexp = "PRODUCTO|SERVICIO", message = "El tipo de bien debe ser PRODUCTO o SERVICIO.")
        String tipoBien,

        @DecimalMin(value = "0", message = "El monto reclamado no puede ser negativo.")
        Double montoReclamado,

        @NotBlank(message = "Describe el producto o servicio.")
        @Size(max = 255, message = "La descripción del bien admite como máximo 255 caracteres.")
        String descripcionBien,

        @NotBlank(message = "El detalle del reclamo es obligatorio.")
        @Size(min = 10, max = 3000, message = "El detalle debe tener entre 10 y 3000 caracteres.")
        String detalleReclamo,

        @NotBlank(message = "Indica qué solicitas a la tienda (pedido del consumidor).")
        @Size(max = 3000, message = "El pedido del consumidor admite como máximo 3000 caracteres.")
        String pedidoConsumidor
) {}
