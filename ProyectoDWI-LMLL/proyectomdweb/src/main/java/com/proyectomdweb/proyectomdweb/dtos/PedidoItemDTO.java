package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.PedidoItem;

import java.math.BigDecimal;

/**
 * Prenda comprada en un pedido, tal como se cobró (foto del catálogo al momento de la compra:
 * no cambia si luego se edita o elimina el producto). productoId/varianteId pueden ser null
 * si el producto ya no existe.
 */
public record PedidoItemDTO(
        Long productoId,
        Long varianteId,
        String sku,
        String nombre,
        String imagen,
        String talla,
        String color,
        Integer cantidad,
        BigDecimal precio,
        BigDecimal subtotal
) {
    public static PedidoItemDTO de(PedidoItem i) {
        return new PedidoItemDTO(i.getProductoId(), i.getProductoDetalleId(), i.getSku(), i.getNombre(),
                i.getImagen(), i.getTalla(), i.getColor(), i.getCantidad(), i.getPrecio(), i.getSubtotal());
    }
}
