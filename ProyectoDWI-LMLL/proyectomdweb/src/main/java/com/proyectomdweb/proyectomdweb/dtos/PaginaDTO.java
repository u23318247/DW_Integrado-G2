package com.proyectomdweb.proyectomdweb.dtos;

import java.util.List;

/**
 * Página de resultados con formato estable para la SPA (no depende de la serialización de Spring Data).
 * "pagina" empieza en 0.
 */
public record PaginaDTO<T>(
        List<T> contenido,
        int pagina,
        int tamanio,
        long totalElementos,
        int totalPaginas,
        boolean primera,
        boolean ultima
) {
    public static final int TAMANIO_MAXIMO = 100;

    /** Recorta la lista completa a la página pedida (page desde 0, size entre 1 y 100). */
    public static <T> PaginaDTO<T> de(List<T> todos, int page, int size) {
        int tamanio = Math.min(Math.max(size, 1), TAMANIO_MAXIMO);
        int pagina = Math.max(page, 0);
        int total = todos.size();
        int totalPaginas = (int) Math.ceil(total / (double) tamanio);
        int desde = Math.min(pagina * tamanio, total);
        int hasta = Math.min(desde + tamanio, total);
        return new PaginaDTO<>(
                List.copyOf(todos.subList(desde, hasta)),
                pagina,
                tamanio,
                total,
                totalPaginas,
                pagina == 0,
                pagina >= totalPaginas - 1
        );
    }
}
