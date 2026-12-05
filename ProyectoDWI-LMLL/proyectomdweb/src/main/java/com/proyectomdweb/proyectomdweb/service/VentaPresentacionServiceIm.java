package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.Venta;
import com.proyectomdweb.proyectomdweb.repository.PedidoRepository;
import com.proyectomdweb.proyectomdweb.repository.VentaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Estadísticas de ventas para el dashboard. Un pedido sigue contando como ingreso después de
 * despacharse y entregarse (antes solo se sumaba PAGADO y el ingreso "desaparecía" al enviar el pedido).
 * La creación de pedidos y comprobantes está en CheckoutService.
 */
@Service
@RequiredArgsConstructor
public class VentaPresentacionServiceIm implements VentaPresentacionService {

    private final PedidoRepository pedidoRepository;
    private final VentaRepository  ventaRepository;

    @Override
    @Transactional(readOnly = true)
    public BigDecimal obtenerTotalIngresosReales() {
        return ESTADOS_COBRADOS.stream()
                .map(ventaRepository::sumarTotalIngresosPorEstado)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Override
    @Transactional(readOnly = true)
    public BigDecimal obtenerIngresosEntre(LocalDateTime inicio, LocalDateTime fin) {
        return ESTADOS_COBRADOS.stream()
                .flatMap(e -> ventaRepository.findByPedidoEstadoAndFechaEmisionBetween(e, inicio, fin).stream())
                .map(Venta::getTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Override
    @Transactional(readOnly = true)
    public long contarVentasCobradas() {
        return ESTADOS_COBRADOS.stream().mapToLong(pedidoRepository::countByEstado).sum();
    }

    @Override
    @Transactional(readOnly = true)
    public long obtenerCantidadPedidosPendientes() {
        return pedidoRepository.countByEstado(EstadoPedido.PENDIENTE);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Long> contarPedidosPorEstado() {
        Map<String, Long> conteo = new LinkedHashMap<>();
        for (EstadoPedido estado : EstadoPedido.values()) {
            conteo.put(estado.name(), pedidoRepository.countByEstado(estado));
        }
        return conteo;
    }
}
