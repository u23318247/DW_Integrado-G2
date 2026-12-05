package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.model.Favorito;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.repository.FavoritoRepository;
import com.proyectomdweb.proyectomdweb.service.ProductoService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

/**
 * Favoritos del usuario autenticado. La clave del usuario es su email (sale del token):
 * ya no se acepta "?usuario=" porque permitía leer o modificar la lista de otra persona.
 */
@RestController
@RequestMapping("/api/favoritos")
@RequiredArgsConstructor
public class ApiFavoritoController {

    private final FavoritoRepository favoritoRepository;
    private final ProductoService productoService;

    @GetMapping
    public List<Map<String, Object>> listar(@AuthenticationPrincipal Usuario usuario) {
        List<Map<String, Object>> respuesta = new ArrayList<>();
        for (Favorito f : favoritoRepository.findByUsuarioClaveOrderByFechaAgregadoDesc(clave(usuario))) {
            Optional<ProductoDTO> prod = productoService.buscarPorId(f.getProductoId());
            if (prod.isPresent()) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("favoritoId", f.getId());
                item.put("fechaAgregado", f.getFechaAgregado());
                item.put("producto", prod.get());
                respuesta.add(item);
            }
        }
        return respuesta;
    }

    /** Solo los IDs de producto, para pintar los corazones del catálogo. */
    @GetMapping("/ids")
    public List<Long> listarIds(@AuthenticationPrincipal Usuario usuario) {
        return favoritoRepository.findByUsuarioClaveOrderByFechaAgregadoDesc(clave(usuario)).stream()
                .map(Favorito::getProductoId)
                .toList();
    }

    /** Agrega el producto si no estaba; lo quita si ya estaba. */
    @PostMapping("/toggle")
    @Transactional
    public Map<String, Object> toggle(@Valid @RequestBody FavoritoRequest body, @AuthenticationPrincipal Usuario usuario) {
        Long productoId = body.productoId();
        if (productoService.buscarPorId(productoId).isEmpty()) {
            throw new RecursoNoEncontradoException("Producto no encontrado con ID: " + productoId);
        }
        String clave = clave(usuario);
        var existente = favoritoRepository.findByUsuarioClaveAndProductoId(clave, productoId);
        if (existente.isPresent()) {
            favoritoRepository.delete(existente.get());
            return Map.of("enFavoritos", false, "productoId", productoId);
        }
        Favorito nuevo = favoritoRepository.save(Favorito.builder()
                .usuarioClave(clave)
                .productoId(productoId)
                .fechaAgregado(LocalDateTime.now())
                .build());
        return Map.of("enFavoritos", true, "favoritoId", nuevo.getId(), "productoId", productoId);
    }

    @DeleteMapping("/{productoId}")
    @Transactional
    public ResponseEntity<Void> quitar(@PathVariable Long productoId, @AuthenticationPrincipal Usuario usuario) {
        favoritoRepository.findByUsuarioClaveAndProductoId(clave(usuario), productoId)
                .ifPresent(favoritoRepository::delete);
        return ResponseEntity.noContent().build();
    }

    private static String clave(Usuario usuario) {
        return usuario.getEmail().toLowerCase(Locale.ROOT);
    }

    public record FavoritoRequest(@NotNull(message = "Indica el producto (productoId).") Long productoId) {}
}
