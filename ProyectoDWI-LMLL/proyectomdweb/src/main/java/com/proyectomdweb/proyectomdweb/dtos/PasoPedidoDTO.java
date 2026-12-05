package com.proyectomdweb.proyectomdweb.dtos;

/** Paso de la línea de tiempo del pedido (Pagado -> En camino -> Entregado). */
public record PasoPedidoDTO(
        String estado,
        String titulo,
        boolean completado,
        boolean actual
) {}
