package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.PedidoDTO;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.PedidoConsultaService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Pedidos del usuario autenticado (el usuario sale del token, nunca de un parámetro).
 * /api/pedidos es un alias para el frontend anterior: ignora cualquier ?usuarioId= que se envíe.
 */
@RestController
@RequestMapping({"/api/mis-pedidos", "/api/pedidos"})
@RequiredArgsConstructor
public class ApiMisPedidosController {

    private final PedidoConsultaService pedidoConsultaService;

    @GetMapping
    public List<PedidoDTO> listar(@AuthenticationPrincipal Usuario usuario) {
        return pedidoConsultaService.misPedidos(usuario.getId());
    }

    @GetMapping("/{id}")
    public PedidoDTO detalle(@PathVariable Long id, @AuthenticationPrincipal Usuario usuario) {
        return pedidoConsultaService.miPedido(usuario.getId(), id);
    }

    /** "Ya recibí mi pedido": ENVIADO -> ENTREGADO. */
    @PostMapping("/{id}/confirmar-recepcion")
    public PedidoDTO confirmarRecepcion(@PathVariable Long id, @AuthenticationPrincipal Usuario usuario) {
        return pedidoConsultaService.confirmarRecepcion(usuario.getId(), id);
    }
}
