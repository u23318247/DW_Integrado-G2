package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.Venta;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Boleta o factura electrónica (tabla ventas). subtotal = operación gravada (sin IGV).
 * pdfUrl: ruta de la API para descargar el PDF (requiere el token del dueño o de ADMIN/VENDEDOR).
 */
public record ComprobanteDTO(
        Long ventaId,
        String tipo,
        String serieCorrelativo,
        LocalDateTime fechaEmision,
        BigDecimal subtotal,
        BigDecimal igv,
        BigDecimal total,
        String metodoPago,
        String pdfUrl
) {
    public static ComprobanteDTO de(Venta v) {
        return new ComprobanteDTO(
                v.getId(),
                v.getTipoComprobante() != null ? v.getTipoComprobante().name() : null,
                v.getSerieCorrelativo(),
                v.getFechaEmision(),
                v.getSubtotal(),
                v.getIgv(),
                v.getTotal(),
                v.getMetodoPago() != null ? v.getMetodoPago().name() : null,
                "/api/comprobantes/" + v.getId() + "/pdf"
        );
    }
}
