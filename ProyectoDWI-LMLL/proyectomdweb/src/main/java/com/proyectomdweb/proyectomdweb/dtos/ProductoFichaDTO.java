package com.proyectomdweb.proyectomdweb.dtos;

import java.util.List;

/**
 * Todo lo que necesita la página de detalle de producto en una sola llamada
 * (GET /api/productos/{id}/ficha): producto con variantes, galería, stock, reseñas y recomendaciones.
 */
public record ProductoFichaDTO(
        ProductoDTO producto,
        List<String> imagenes,
        int stockTotal,
        boolean agotado,
        ResenasResumenDTO resenas,
        List<ProductoDTO> recomendaciones
) {}
