package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ReclamacionPublicaDTO;
import com.proyectomdweb.proyectomdweb.dtos.ReclamacionRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.Reclamacion;
import com.proyectomdweb.proyectomdweb.service.ReclamacionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

/** Libro de Reclamaciones virtual (público). La gestión está en /api/admin/reclamaciones. */
@RestController
@RequestMapping("/api/reclamaciones")
@RequiredArgsConstructor
public class ApiReclamacionController {

    private final ReclamacionService reclamacionService;

    @PostMapping
    public ResponseEntity<Map<String, Object>> registrar(@Valid @RequestBody ReclamacionRequest request) {
        Reclamacion guardada = reclamacionService.registrar(request);
        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("codigoReclamo", guardada.getCodigoReclamo());
        respuesta.put("estado", guardada.getEstado());
        respuesta.put("fechaRegistro", guardada.getFechaRegistro());
        respuesta.put("plazoDiasHabiles", ReclamacionPublicaDTO.PLAZO_LEGAL_DIAS_HABILES);
        respuesta.put("mensaje", "Registramos tu " + guardada.getTipo().toLowerCase()
                + " con el código " + guardada.getCodigoReclamo()
                + ". Te responderemos en un plazo máximo de 15 días hábiles.");
        return ResponseEntity.status(HttpStatus.CREATED).body(respuesta);
    }

    /** Estado de una reclamación por su código (sin datos personales). */
    @GetMapping("/{codigo}")
    public ReclamacionPublicaDTO consultar(@PathVariable String codigo) {
        return reclamacionService.consultarPorCodigo(codigo)
                .map(ReclamacionPublicaDTO::de)
                .orElseThrow(() -> ApiException.noEncontrado("No existe una reclamación con el código " + codigo + "."));
    }
}
