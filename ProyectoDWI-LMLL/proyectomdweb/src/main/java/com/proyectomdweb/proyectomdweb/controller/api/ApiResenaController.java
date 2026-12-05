package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ResenaRequest;
import com.proyectomdweb.proyectomdweb.dtos.ResenasResumenDTO;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.model.Resena;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.repository.ResenaRepository;
import com.proyectomdweb.proyectomdweb.service.ProductoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;

/** Reseñas: leer es público; publicar requiere sesión (el autor sale del token). */
@RestController
@RequestMapping("/api/resenas")
@RequiredArgsConstructor
public class ApiResenaController {

    private final ResenaRepository resenaRepository;
    private final ProductoService productoService;

    @GetMapping("/producto/{productoId}")
    public ResenasResumenDTO listarPorProducto(@PathVariable Long productoId) {
        return ResenasResumenDTO.de(productoId, resenaRepository.findByProductoIdOrderByFechaCreacionDesc(productoId));
    }

    @PostMapping
    public ResponseEntity<Resena> crear(@Valid @RequestBody ResenaRequest request,
                                        @AuthenticationPrincipal Usuario usuario) {
        if (productoService.buscarPorId(request.productoId()).isEmpty()) {
            throw new RecursoNoEncontradoException("Producto no encontrado con ID: " + request.productoId());
        }
        String autor = usuario.getNombre() != null && !usuario.getNombre().isBlank()
                ? usuario.getNombre().trim() : "Cliente LMLL";
        Resena guardada = resenaRepository.save(Resena.builder()
                .productoId(request.productoId())
                .autor(autor.length() > 80 ? autor.substring(0, 80) : autor)
                .calificacion(request.calificacion())
                .comentario(request.comentario().trim())
                .fechaCreacion(LocalDateTime.now())
                .build());
        return ResponseEntity.status(HttpStatus.CREATED).body(guardada);
    }
}
