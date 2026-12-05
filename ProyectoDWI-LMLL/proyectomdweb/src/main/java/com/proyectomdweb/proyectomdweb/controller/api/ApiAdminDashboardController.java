package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.DashboardDTO;
import com.proyectomdweb.proyectomdweb.dtos.IngresosDTO;
import com.proyectomdweb.proyectomdweb.service.DashboardService;
import com.proyectomdweb.proyectomdweb.service.InventarioService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Panel de administración.
 *  - GET /api/admin/dashboard : ADMIN, VENDEDOR
 *  - GET /api/admin/ingresos  : solo ADMIN
 */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class ApiAdminDashboardController {

    private final DashboardService dashboardService;

    @GetMapping("/dashboard")
    public DashboardDTO dashboard(@RequestParam(defaultValue = "" + InventarioService.UMBRAL_CRITICO) int umbralStock) {
        if (umbralStock < 0 || umbralStock > 10000) {
            throw new IllegalArgumentException("umbralStock debe estar entre 0 y 10000.");
        }
        return dashboardService.resumen(umbralStock);
    }

    /** Ingresos del año (12 meses) o, con ?mes=, de cada día del mes. */
    @GetMapping("/ingresos")
    public IngresosDTO ingresos(@RequestParam(required = false) Integer anio,
                                @RequestParam(required = false) Integer mes) {
        return dashboardService.ingresos(anio, mes);
    }
}
