package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.model.EstadoPedido;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;

public interface VentaPresentacionService {

    /** Estados en los que el pedido ya fue cobrado (cuentan como ingreso). */
    Set<EstadoPedido> ESTADOS_COBRADOS = Set.of(EstadoPedido.PAGADO, EstadoPedido.ENVIADO, EstadoPedido.ENTREGADO);

    /** Suma de ventas cobradas (PAGADO + ENVIADO + ENTREGADO). */
    BigDecimal obtenerTotalIngresosReales();

    /** Suma de ventas cobradas con fecha de emisión dentro del rango. */
    BigDecimal obtenerIngresosEntre(LocalDateTime inicio, LocalDateTime fin);

    /** Cantidad de ventas cobradas (para el ticket promedio). */
    long contarVentasCobradas();

    long obtenerCantidadPedidosPendientes();

    /** Pedidos por estado, con todos los estados presentes (0 si no hay). */
    Map<String, Long> contarPedidosPorEstado();
}
