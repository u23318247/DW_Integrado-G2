package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ReclamacionRespuestaRequest;
import com.proyectomdweb.proyectomdweb.model.Reclamacion;
import com.proyectomdweb.proyectomdweb.service.ReclamacionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Gestión del Libro de Reclamaciones (ADMIN, VENDEDOR). Devuelve los registros completos. */
@RestController
@RequestMapping("/api/admin/reclamaciones")
@RequiredArgsConstructor
public class ApiAdminReclamacionController {

    private final ReclamacionService reclamacionService;

    @GetMapping
    public List<Reclamacion> listar(@RequestParam(required = false) String estado) {
        return reclamacionService.listar(estado);
    }

    @PatchMapping("/{id}")
    public Reclamacion responder(@PathVariable Long id, @Valid @RequestBody ReclamacionRespuestaRequest request) {
        return reclamacionService.responder(id, request);
    }
}
