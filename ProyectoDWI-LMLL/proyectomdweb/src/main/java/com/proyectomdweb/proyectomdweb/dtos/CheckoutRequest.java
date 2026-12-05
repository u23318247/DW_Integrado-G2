package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Confirmar compra (POST /api/checkout, requiere sesión).
 * El backend recalcula precios, valida stock y cupón, cobra con la pasarela (simulada en local)
 * y, si el pago se aprueba, registra pedido + comprobante y descuenta stock en una sola transacción.
 */
public record CheckoutRequest(
        @NotEmpty(message = "El carrito está vacío.")
        @Size(max = 50, message = "El carrito admite como máximo 50 prendas distintas.")
        @Valid
        List<ItemCarritoRequest> items,

        @NotNull(message = "Faltan los datos del cliente.")
        @Valid
        Cliente cliente,

        @NotNull(message = "Faltan los datos de envío.")
        @Valid
        Envio envio,

        @NotBlank(message = "El tipo de comprobante es obligatorio.")
        @Pattern(regexp = "BOLETA|FACTURA", message = "El tipo de comprobante debe ser BOLETA o FACTURA.")
        String tipoComprobante,

        /* Solo FACTURA: RUC de 11 dígitos (empieza con 10 o 20) y razón social. */
        String ruc,
        String razonSocial,

        String cuponCodigo,

        @NotNull(message = "Faltan los datos del pago.")
        @Valid
        Pago pago,

        /* UUID que genera la SPA por intento de compra: si se reenvía, no se cobra dos veces. */
        @Size(max = 100, message = "idempotencyKey admite como máximo 100 caracteres.")
        String idempotencyKey
) {

    public record Cliente(
            @NotBlank(message = "Los nombres son obligatorios.")
            @Size(max = 60, message = "Los nombres admiten como máximo 60 caracteres.")
            String nombres,

            @NotBlank(message = "Los apellidos son obligatorios.")
            @Size(max = 60, message = "Los apellidos admiten como máximo 60 caracteres.")
            String apellidos,

            @NotBlank(message = "El DNI es obligatorio.")
            @Pattern(regexp = "^\\d{8}$", message = "El DNI debe tener 8 dígitos.")
            String dni,

            @NotBlank(message = "El correo es obligatorio.")
            @Email(message = "El formato del correo no es válido.")
            String email,

            @NotBlank(message = "El celular es obligatorio.")
            @Pattern(regexp = "^9\\d{8}$", message = "El celular debe tener 9 dígitos y empezar con 9.")
            String telefono
    ) {}

    public record Envio(
            @NotBlank(message = "La dirección es obligatoria.")
            @Size(min = 5, max = 150, message = "La dirección debe tener entre 5 y 150 caracteres.")
            String direccion,

            @NotBlank(message = "El distrito es obligatorio.")
            @Size(max = 60, message = "El distrito admite como máximo 60 caracteres.")
            String distrito,

            @Size(max = 60, message = "La provincia admite como máximo 60 caracteres.")
            String provincia,

            @Size(max = 60, message = "El departamento admite como máximo 60 caracteres.")
            String departamento,

            @Size(max = 120, message = "La referencia admite como máximo 120 caracteres.")
            String referencia
    ) {}

    /**
     * Datos para la pasarela. Según "metodo":
     *  - TARJETA_CREDITO / TARJETA_DEBITO: numeroTarjeta, titular, vencimiento (MM/AA) y cvv.
     *  - YAPE / PLIN: celular y codigoAprobacion (6 dígitos que da la app).
     * Los datos de tarjeta solo se usan para autorizar: nunca se guardan ni se registran en logs.
     */
    public record Pago(
            @NotBlank(message = "El método de pago es obligatorio.")
            @Pattern(regexp = "TARJETA_CREDITO|TARJETA_DEBITO|YAPE|PLIN",
                    message = "El método de pago debe ser TARJETA_CREDITO, TARJETA_DEBITO, YAPE o PLIN.")
            String metodo,
            String numeroTarjeta,
            String titular,
            String vencimiento,
            String cvv,
            String celular,
            String codigoAprobacion
    ) {
        @Override
        public String toString() {
            // Evita que un log accidental imprima la tarjeta o el CVV
            return "Pago[metodo=" + metodo + "]";
        }
    }
}
