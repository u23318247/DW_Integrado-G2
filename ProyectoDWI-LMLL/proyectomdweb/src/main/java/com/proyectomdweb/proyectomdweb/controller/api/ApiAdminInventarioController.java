package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.InventarioItemDTO;
import com.proyectomdweb.proyectomdweb.dtos.ReabastecerRequest;
import com.proyectomdweb.proyectomdweb.service.InventarioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Inventario por variante (SKU).
 *  - GET  /api/admin/inventario                          : ADMIN, VENDEDOR, ALMACENERO
 *  - POST /api/admin/inventario/{detalleId}/reabastecer  : ADMIN, ALMACENERO
 */
@RestController
@RequestMapping("/api/admin/inventario")
@RequiredArgsConstructor
public class ApiAdminInventarioController {

    private final InventarioService inventarioService;

    @GetMapping
    public List<InventarioItemDTO> listar(
            @RequestParam(defaultValue = "" + InventarioService.UMBRAL_CRITICO) int umbral,
            @RequestParam(defaultValue = "false") boolean soloCriticos,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Long productoId) {
        return inventarioService.listar(umbral, soloCriticos, q, productoId);
    }

    @PostMapping("/{detalleId}/reabastecer")
    public InventarioItemDTO reabastecer(@PathVariable Long detalleId,
                                         @Valid @RequestBody ReabastecerRequest request) {
        return inventarioService.reabastecer(detalleId, request);
    }
}
