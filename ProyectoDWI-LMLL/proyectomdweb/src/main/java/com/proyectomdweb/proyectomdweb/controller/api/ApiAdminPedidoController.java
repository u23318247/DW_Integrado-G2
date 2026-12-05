package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.CambioEstadoRequest;
import com.proyectomdweb.proyectomdweb.dtos.EntregaRequest;
import com.proyectomdweb.proyectomdweb.dtos.PaginaDTO;
import com.proyectomdweb.proyectomdweb.dtos.PedidoDTO;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.PedidoConsultaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

/**
 * Gestión de pedidos del personal.
 *  - GET    /api/admin/pedidos               : ADMIN, VENDEDOR, ALMACENERO, REPARTIDOR
 *  - GET    /api/admin/pedidos/{id}          : ADMIN, VENDEDOR, ALMACENERO, REPARTIDOR
 *  - PATCH  /api/admin/pedidos/{id}/estado   : ADMIN, VENDEDOR, REPARTIDOR (repartidor solo ENVIADO)
 *  - POST   /api/admin/pedidos/{id}/entregar : ADMIN, VENDEDOR, REPARTIDOR (con el PIN del cliente)
 */
@RestController
@RequestMapping("/api/admin/pedidos")
@RequiredArgsConstructor
public class ApiAdminPedidoController {

    private final PedidoConsultaService pedidoConsultaService;

    @GetMapping
    public PaginaDTO<PedidoDTO> listar(
            @RequestParam(required = false) String estado,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return pedidoConsultaService.listarAdmin(estado, q, desde, hasta, page, size);
    }

    @GetMapping("/{id}")
    public PedidoDTO detalle(@PathVariable Long id) {
        return pedidoConsultaService.detalleAdmin(id);
    }

    @PatchMapping("/{id}/estado")
    public PedidoDTO cambiarEstado(@PathVariable Long id,
                                   @Valid @RequestBody CambioEstadoRequest request,
                                   @AuthenticationPrincipal Usuario actor) {
        return pedidoConsultaService.cambiarEstado(id, request.estado(), actor);
    }

    @PostMapping("/{id}/entregar")
    public PedidoDTO entregar(@PathVariable Long id,
                              @Valid @RequestBody EntregaRequest request,
                              @AuthenticationPrincipal Usuario actor) {
        return pedidoConsultaService.entregarConPin(id, request.pin(), actor);
    }
}
