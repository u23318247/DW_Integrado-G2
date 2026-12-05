package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Indicadores del panel de administración (GET /api/admin/dashboard).
 * Ingresos = ventas con pedido PAGADO, ENVIADO o ENTREGADO. ticketPromedio = ingresosTotales / ventasCobradas.
 * ingresosHoy = ventas cobradas emitidas hoy (00:00 a 23:59:59, hora del servidor).
 * stockCritico: hasta 20 variantes con stock <= umbralStockCritico, de menor a mayor stock.
 */
public record DashboardDTO(
        long totalProductos,
        long productosDisponibles,
        long totalVariantes,
        long unidadesEnStock,
        long totalClientes,
        long totalUsuarios,
        BigDecimal ingresosTotales,
        BigDecimal ingresosHoy,
        BigDecimal ingresosMesActual,
        BigDecimal ticketPromedio,
        long ventasCobradas,
        long totalPedidos,
        Map<String, Long> pedidosPorEstado,
        long reclamacionesPendientes,
        int umbralStockCritico,
        List<InventarioItemDTO> stockCritico
) {}
