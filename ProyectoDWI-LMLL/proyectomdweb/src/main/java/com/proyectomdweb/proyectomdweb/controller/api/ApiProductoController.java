package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.FiltroCatalogo;
import com.proyectomdweb.proyectomdweb.dtos.InventarioItemDTO;
import com.proyectomdweb.proyectomdweb.dtos.PaginaDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoFichaDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoRequest;
import com.proyectomdweb.proyectomdweb.dtos.VarianteRequest;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.service.CatalogoService;
import com.proyectomdweb.proyectomdweb.service.InventarioService;
import com.proyectomdweb.proyectomdweb.service.ProductoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.math.BigDecimal;
import java.net.URI;
import java.util.List;
import java.util.Map;

/**
 * Catálogo. Lectura pública; crear/editar con ADMIN o VENDEDOR; eliminar solo ADMIN (ver SecurityConfig).
 */
@RestController
@RequestMapping("/api/productos")
@RequiredArgsConstructor
public class ApiProductoController {

    private final ProductoService productoService;
    private final CatalogoService catalogoService;
    private final InventarioService inventarioService;

    /** Lista completa con filtros opcionales (sin paginar). */
    @GetMapping
    public List<ProductoDTO> listar(
            @RequestParam(required = false) Long categoriaId,
            @RequestParam(required = false) String genero,
            @RequestParam(required = false) String texto,
            @RequestParam(required = false) BigDecimal precioMin,
            @RequestParam(required = false) BigDecimal precioMax,
            @RequestParam(defaultValue = "false") boolean soloDisponibles,
            @RequestParam(required = false) String orden) {
        return catalogoService.buscar(
                new FiltroCatalogo(categoriaId, genero, texto, precioMin, precioMax, soloDisponibles, orden));
    }

    /**
     * Mismos filtros que GET /api/productos, paginados (page desde 0, size máx. 100).
     * "disponibilidad" (opcional, para el panel): true = solo activos, false = solo desactivados.
     */
    @GetMapping("/paginado")
    public PaginaDTO<ProductoDTO> listarPaginado(
            @RequestParam(required = false) Long categoriaId,
            @RequestParam(required = false) String genero,
            @RequestParam(required = false) String texto,
            @RequestParam(required = false) BigDecimal precioMin,
            @RequestParam(required = false) BigDecimal precioMax,
            @RequestParam(defaultValue = "false") boolean soloDisponibles,
            @RequestParam(required = false) String orden,
            @RequestParam(required = false) Boolean disponibilidad,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        return catalogoService.buscarPaginado(
                new FiltroCatalogo(categoriaId, genero, texto, precioMin, precioMax, soloDisponibles, orden,
                        disponibilidad),
                page, size);
    }

    @GetMapping("/{id}")
    public ProductoDTO buscarPorId(@PathVariable Long id) {
        return productoService.buscarPorId(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + id));
    }

    /** Detalle completo para la página de producto: variantes, galería, stock, reseñas y recomendaciones. */
    @GetMapping("/{id}/ficha")
    public ProductoFichaDTO ficha(@PathVariable Long id) {
        return catalogoService.ficha(id);
    }

    @PostMapping
    public ResponseEntity<ProductoDTO> crear(@Valid @RequestBody ProductoRequest request) {
        ProductoDTO nuevoDto = new ProductoDTO(
                null,
                request.nombre(),
                request.genero(),
                request.imagenUrl(),
                request.precioBase(),
                request.disponibilidad(),
                request.categoriaId(),
                null
        );
        ProductoDTO guardado = productoService.guardar(nuevoDto);

        URI location = ServletUriComponentsBuilder
                .fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(guardado.id())
                .toUri();

        return ResponseEntity.created(location).body(guardado);
    }

    @PutMapping("/{id}")
    public ProductoDTO actualizar(@PathVariable Long id, @Valid @RequestBody ProductoRequest request) {
        if (productoService.buscarPorId(id).isEmpty()) {
            throw new RecursoNoEncontradoException("Producto no encontrado con ID: " + id);
        }
        ProductoDTO updateDto = new ProductoDTO(
                id,
                request.nombre(),
                request.genero(),
                request.imagenUrl(),
                request.precioBase(),
                request.disponibilidad(),
                request.categoriaId(),
                null
        );
        return productoService.guardar(updateDto);
    }

    // Operación PATCH según Laboratorio 4: Actualización parcial
    @PatchMapping("/{id}/disponibilidad")
    public ProductoDTO actualizarDisponibilidad(@PathVariable Long id, @RequestBody Map<String, Boolean> payload) {
        ProductoDTO actual = productoService.buscarPorId(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + id));

        Boolean nuevaDisponibilidad = payload.get("disponibilidad");
        if (nuevaDisponibilidad == null) {
            throw new IllegalArgumentException("El campo 'disponibilidad' es requerido.");
        }

        ProductoDTO dtoModificado = new ProductoDTO(
                actual.id(),
                actual.nombre(),
                actual.genero(),
                actual.imagenUrl(),
                actual.precioBase(),
                nuevaDisponibilidad,
                actual.categoriaId(),
                actual.categoriaNombre()
        );
        return productoService.guardar(dtoModificado);
    }

    /** Agrega una variante (talla/color/stock) a un producto. ADMIN o VENDEDOR. */
    @PostMapping("/{id}/variantes")
    public ResponseEntity<InventarioItemDTO> agregarVariante(@PathVariable Long id,
                                                             @Valid @RequestBody VarianteRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(inventarioService.agregarVariante(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        if (productoService.buscarPorId(id).isEmpty()) {
            throw new RecursoNoEncontradoException("Producto no encontrado con ID: " + id);
        }
        productoService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
