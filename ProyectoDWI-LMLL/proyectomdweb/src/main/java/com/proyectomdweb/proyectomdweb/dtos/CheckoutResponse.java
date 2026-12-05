package com.proyectomdweb.proyectomdweb.dtos;

/**
 * Respuesta de POST /api/checkout cuando el pago fue APROBADO (201).
 * codigoEntrega = PIN de 4 dígitos que el cliente muestra al repartidor para recibir el paquete.
 * resumen = la cotización con la que se cobró (líneas, cupón, envío, IGV).
 */
public record CheckoutResponse(
        Long pedidoId,
        String codigoSeguimiento,
        String estado,
        String mensaje,
        PagoDTO pago,
        ComprobanteDTO comprobante,
        CotizacionDTO resumen,
        String codigoEntrega,
        String direccionEnvio,
        String telefonoContacto
) {}
