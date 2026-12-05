package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.CheckoutRequest;

import java.math.BigDecimal;
import java.util.Map;

/**
 * Contrato con la pasarela de pagos. El checkout solo conoce esta interfaz:
 * para usar un proveedor real (PayU, Culqi, Mercado Pago, Niubiz) basta con otra
 * implementación de autorizar(); el resto del flujo (pedido, stock, comprobante) no cambia.
 *
 * En este proyecto la implementación activa es PasarelaSimulada (app.pagos.modo=SIMULADO).
 */
public interface PasarelaPago {

    /** Nombre del modo, p. ej. "SIMULADO". */
    String modo();

    /**
     * Autoriza el cobro. Devuelve aprobado=false con el motivo si el emisor lo rechaza.
     * Lanza ApiException 400 si los datos del medio de pago tienen un formato inválido.
     */
    ResultadoPago autorizar(BigDecimal monto, String moneda, String referencia, CheckoutRequest.Pago datos);

    /** Información pública para la SPA (modo, métodos y datos de prueba). */
    Map<String, Object> configuracionPublica();

    record ResultadoPago(
            boolean aprobado,
            String codigoOperacion,
            String mensaje,
            String medio
    ) {}
}
