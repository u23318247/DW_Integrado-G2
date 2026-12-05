package com.proyectomdweb.proyectomdweb.dtos;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Pide al backend el resumen oficial del carrito (POST /api/checkout/cotizar, público):
 * precios reales, stock disponible, cupón y envío. No crea nada.
 */
public record CotizacionRequest(
        @NotEmpty(message = "El carrito está vacío.")
        @Size(max = 50, message = "El carrito admite como máximo 50 prendas distintas.")
        @Valid
        List<ItemCarritoRequest> items,

        String cuponCodigo,

        /* Distrito de entrega; si falta se estima con la tarifa de Lima. */
        String distrito
) {}
