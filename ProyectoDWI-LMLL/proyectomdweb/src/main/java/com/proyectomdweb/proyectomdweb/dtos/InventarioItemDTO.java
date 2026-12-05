package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;

import java.math.BigDecimal;

/**
 * Una variante (SKU) vista desde inventario: producto, talla, color, stock y precio final.
 * "critico" = stock menor o igual al umbral consultado.
 */
public record InventarioItemDTO(
        Long detalleId,
        Long productoId,
        String producto,
        String sku,
        String nombreCompleto,
        String talla,
        String color,
        String marca,
        Integer stock,
        BigDecimal precio,
        boolean critico
) {
    public static InventarioItemDTO de(ProductoDetalle d, int umbralCritico) {
        BigDecimal base = d.getPrecioBase() != null ? d.getPrecioBase() : BigDecimal.ZERO;
        BigDecimal extra = d.getPrecioAdicional() != null ? d.getPrecioAdicional() : BigDecimal.ZERO;
        int stock = d.getStock() != null ? d.getStock() : 0;
        return new InventarioItemDTO(
                d.getId(),
                d.getProducto() != null ? d.getProducto().getId() : null,
                d.getProducto() != null ? d.getProducto().getNombre() : null,
                d.getCodigo(),
                d.getNombreCompleto(),
                d.getTalla(),
                d.getColor(),
                d.getMarca(),
                stock,
                base.add(extra),
                stock <= umbralCritico
        );
    }
}
