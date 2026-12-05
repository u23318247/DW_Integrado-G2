package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;

/**
 * Filtros del catálogo (GET /api/productos y /api/productos/paginado). Todos opcionales.
 *
 * @param genero          Hombre | Mujer | Unisex. Con Hombre o Mujer también se incluyen las prendas Unisex.
 * @param texto           busca en el nombre del producto y en su categoría (sin distinguir mayúsculas).
 * @param precioMin       precio base mínimo (incluido).
 * @param precioMax       precio base máximo (incluido).
 * @param soloDisponibles true = oculta productos con disponibilidad=false o sin stock.
 * @param orden           relevancia (por defecto) | precio_asc | precio_desc | nombre_asc | nombre_desc | nuevos
 * @param disponibilidad  true = solo productos activos, false = solo desactivados, null = todos
 *                        (filtro del panel de administración; no mira el stock).
 */
public record FiltroCatalogo(
        Long categoriaId,
        String genero,
        String texto,
        BigDecimal precioMin,
        BigDecimal precioMax,
        boolean soloDisponibles,
        String orden,
        Boolean disponibilidad
) {
    /** Filtros de la tienda (sin el filtro de disponibilidad del panel). */
    public FiltroCatalogo(Long categoriaId, String genero, String texto, BigDecimal precioMin,
                          BigDecimal precioMax, boolean soloDisponibles, String orden) {
        this(categoriaId, genero, texto, precioMin, precioMax, soloDisponibles, orden, null);
    }
}
