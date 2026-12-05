package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;

/**
 * Línea del carrito validada por el servidor. Precios en soles con IGV incluido.
 * disponible=false indica un problema (variante inexistente, producto no disponible o stock
 * insuficiente) y "problema" lo explica; esa línea no suma al subtotal.
 */
public record LineaCotizacionDTO(
        Long varianteId,
        Long productoId,
        String sku,
        String nombre,
        String talla,
        String color,
        String imagenUrl,
        BigDecimal precioUnitario,
        Integer cantidad,
        BigDecimal subtotal,
        Integer stockDisponible,
        boolean disponible,
        String problema
) {}
