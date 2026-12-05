package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.Resena;

import java.util.List;

/** Reseñas de un producto con su promedio (1 decimal) y cantidad. */
public record ResenasResumenDTO(
        Long productoId,
        int total,
        double promedio,
        List<Resena> resenas
) {
    public static ResenasResumenDTO de(Long productoId, List<Resena> resenas) {
        double promedio = resenas.stream().mapToInt(Resena::getCalificacion).average().orElse(0.0);
        return new ResenasResumenDTO(productoId, resenas.size(), Math.round(promedio * 10.0) / 10.0, resenas);
    }
}
