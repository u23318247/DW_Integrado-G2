package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.service.CatalogoService;
import com.proyectomdweb.proyectomdweb.service.ProductoService;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.*;

/** "Completa tu outfit": hasta 4 productos de otras categorías y género compatible (público). */
@RestController
@RequestMapping("/api/recomendaciones")
@RequiredArgsConstructor
public class ApiRecomendacionController {

    private final ProductoService productoService;
    private final CatalogoService catalogoService;

    @GetMapping("/producto/{id}")
    public Map<String, Object> recomendarOutfit(@PathVariable Long id) {
        ProductoDTO base = productoService.buscarPorId(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + id));
        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("productoBase", base.nombre());
        respuesta.put("outfitSugerido", catalogoService.recomendar(id));
        return respuesta;
    }
}
