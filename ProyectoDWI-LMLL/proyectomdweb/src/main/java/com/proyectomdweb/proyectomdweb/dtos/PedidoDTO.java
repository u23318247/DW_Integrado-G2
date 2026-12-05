package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Pedido para "Mis pedidos" y para el panel de administración (mismo formato).
 *
 * - codigoSeguimiento: código público aleatorio (LMLL-XXXXXXXX) para /api/seguimiento/{codigo}.
 * - fecha: fecha de registro del pedido.
 * - items: prendas compradas (precio y datos al momento de la compra); cantidadPrendas = suma de cantidades.
 * - codigoEntrega: PIN de entrega; SOLO lo recibe el dueño del pedido (null en administración).
 * - cliente: SOLO en administración (null en "Mis pedidos").
 * - comprobante: null si el pedido no tiene venta asociada.
 * - puedeConfirmarRecepcion: true cuando está ENVIADO (el cliente puede marcarlo como recibido).
 */
public record PedidoDTO(
        Long id,
        String codigoSeguimiento,
        String estado,
        String estadoDescripcion,
        BigDecimal total,
        LocalDateTime fecha,
        List<PedidoItemDTO> items,
        int cantidadPrendas,
        String direccionEnvio,
        String telefonoContacto,
        String codigoEntrega,
        ComprobanteDTO comprobante,
        ClienteResumenDTO cliente,
        List<PasoPedidoDTO> pasos,
        boolean puedeConfirmarRecepcion
) {}
