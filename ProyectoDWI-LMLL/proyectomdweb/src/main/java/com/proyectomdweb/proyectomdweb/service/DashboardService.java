package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.DashboardDTO;
import com.proyectomdweb.proyectomdweb.dtos.GraficaDataDTO;
import com.proyectomdweb.proyectomdweb.dtos.IngresosDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.repository.PedidoRepository;
import com.proyectomdweb.proyectomdweb.repository.ReclamacionRepository;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;

/** Indicadores del dashboard e ingresos por período (reemplaza a AdminController y AdminEstadisticasController). */
@Service
@RequiredArgsConstructor
public class DashboardService {

    private static final int MAX_STOCK_CRITICO = 20;

    private final ProductoService productoService;
    private final VentaPresentacionService ventaService;
    private final PresentacionDatosService presentacionDatosService;
    private final InventarioService inventarioService;
    private final UsuarioRepository usuarioRepository;
    private final PedidoRepository pedidoRepository;
    private final ReclamacionRepository reclamacionRepository;

    @Transactional(readOnly = true)
    public DashboardDTO resumen(int umbralStock) {
        List<ProductoDTO> productos = productoService.listarTodos();
        long disponibles = productos.stream().filter(p -> Boolean.TRUE.equals(p.disponibilidad())).count();
        long variantes = productos.stream().mapToLong(p -> p.variantes().size()).sum();
        long unidades = productos.stream().mapToLong(CatalogoService::stockTotal).sum();

        long clientes = usuarioRepository.findAll().stream()
                .filter(u -> Rol.desdeTexto(u.getRol()) == Rol.ROLE_CLIENTE)
                .count();

        BigDecimal ingresos = Montos.redondear(ventaService.obtenerTotalIngresosReales());
        LocalDate hoy = LocalDate.now();
        BigDecimal ingresosHoy = Montos.redondear(ventaService.obtenerIngresosEntre(
                hoy.atStartOfDay(), hoy.atTime(23, 59, 59, 999_999_999)));
        YearMonth mes = YearMonth.now();
        BigDecimal ingresosMes = Montos.redondear(ventaService.obtenerIngresosEntre(
                mes.atDay(1).atStartOfDay(), mes.atEndOfMonth().atTime(23, 59, 59)));
        long ventas = ventaService.contarVentasCobradas();
        BigDecimal ticket = ventas == 0 ? BigDecimal.ZERO.setScale(2)
                : ingresos.divide(BigDecimal.valueOf(ventas), 2, RoundingMode.HALF_UP);

        long reclamosPendientes = reclamacionRepository.findAll().stream()
                .filter(r -> "PENDIENTE".equalsIgnoreCase(r.getEstado()))
                .count();

        return new DashboardDTO(
                productos.size(),
                disponibles,
                variantes,
                unidades,
                clientes,
                usuarioRepository.count(),
                ingresos,
                ingresosHoy,
                ingresosMes,
                ticket,
                ventas,
                pedidoRepository.count(),
                ventaService.contarPedidosPorEstado(),
                reclamosPendientes,
                umbralStock,
                inventarioService.stockCritico(umbralStock, MAX_STOCK_CRITICO)
        );
    }

    @Transactional(readOnly = true)
    public IngresosDTO ingresos(Integer anio, Integer mes) {
        int anioConsulta = anio != null ? anio : LocalDate.now().getYear();
        if (anioConsulta < 2000 || anioConsulta > 2100) {
            throw new IllegalArgumentException("El año debe estar entre 2000 y 2100.");
        }
        if (mes != null && (mes < 1 || mes > 12)) {
            throw new IllegalArgumentException("El mes debe estar entre 1 y 12.");
        }
        List<GraficaDataDTO> puntos = mes == null
                ? presentacionDatosService.obtenerIngresosAnuales(anioConsulta)
                : presentacionDatosService.obtenerIngresosMensuales(anioConsulta, mes);
        BigDecimal total = Montos.redondear(puntos.stream()
                .map(GraficaDataDTO::total)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        return new IngresosDTO(anioConsulta, mes, mes == null ? "ANUAL" : "MENSUAL", total, puntos);
    }
}
