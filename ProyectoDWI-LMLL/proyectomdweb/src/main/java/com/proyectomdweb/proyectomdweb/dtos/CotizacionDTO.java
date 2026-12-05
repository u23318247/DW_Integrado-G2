package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;
import java.util.List;

/**
 * Resumen oficial del carrito calculado por el backend (todos los montos en PEN, IGV incluido):
 *
 *   subtotal   = suma de (precioUnitario x cantidad) de las líneas válidas
 *   descuento  = cupón aplicado sobre el subtotal
 *   costoEnvio = tarifa del distrito (gratis si subtotal - descuento >= 299)
 *   total      = subtotal - descuento + costoEnvio      (lo que se cobra)
 *   opGravada  = total / 1.18   e   igv = total - opGravada   (desglose para el comprobante)
 *
 * valido=false si alguna línea tiene problema o el cupón no aplica; "problemas" lista los motivos.
 */
public record CotizacionDTO(
        boolean valido,
        List<String> problemas,
        List<LineaCotizacionDTO> items,
        int cantidadPrendas,
        BigDecimal subtotal,
        CuponEvaluacionDTO cupon,
        BigDecimal descuento,
        EnvioDTO envio,
        BigDecimal costoEnvio,
        BigDecimal total,
        BigDecimal opGravada,
        BigDecimal igv,
        String moneda
) {}
