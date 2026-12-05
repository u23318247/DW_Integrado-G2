package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.SeguimientoDTO;
import com.proyectomdweb.proyectomdweb.service.PedidoConsultaService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Seguimiento público por código de pedido (LMLL-000015). Reemplaza a /api/tracking/{codigo},
 * que inventaba repartidor y coordenadas y exponía dirección y PIN a cualquiera.
 */
@RestController
@RequestMapping("/api/seguimiento")
@RequiredArgsConstructor
public class ApiSeguimientoController {

    private final PedidoConsultaService pedidoConsultaService;

    @GetMapping("/{codigo}")
    public SeguimientoDTO consultar(@PathVariable String codigo) {
        return pedidoConsultaService.seguimiento(codigo);
    }
}
