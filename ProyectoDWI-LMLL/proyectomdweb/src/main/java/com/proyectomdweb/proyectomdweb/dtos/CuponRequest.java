package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Alta de cupón (POST /api/cupones, solo ADMIN). */
public record CuponRequest(
        @NotBlank(message = "El código es obligatorio.")
        @Pattern(regexp = "^[A-Za-z0-9_-]{3,40}$", message = "El código debe tener de 3 a 40 letras, números, guion o guion bajo.")
        String codigo,

        @NotNull(message = "El porcentaje de descuento es obligatorio.")
        @DecimalMin(value = "1", message = "El descuento mínimo es 1%.")
        @DecimalMax(value = "90", message = "El descuento máximo es 90%.")
        BigDecimal porcentajeDescuento,

        @DecimalMin(value = "0", message = "El monto mínimo no puede ser negativo.")
        BigDecimal montoMinimo,

        @Future(message = "La fecha de expiración debe ser futura.")
        LocalDate fechaExpiracion,

        @Min(value = 1, message = "Los usos máximos deben ser al menos 1.")
        Integer usosMaximos
) {}
