package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.FiltroCatalogo;
import com.proyectomdweb.proyectomdweb.dtos.PaginaDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoDetalleDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoFichaDTO;
import com.proyectomdweb.proyectomdweb.dtos.ResenasResumenDTO;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.repository.ResenaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * Catálogo de la tienda: filtros, orden, paginación, ficha de producto y recomendaciones.
 *
 * El catálogo es pequeño (decenas de productos), así que se filtra en memoria sobre
 * ProductoService.listarTodos(), que ya trae categoría y variantes sin N+1.
 */
@Service
@RequiredArgsConstructor
public class CatalogoService {

    public static final Map<String, Comparator<ProductoDTO>> ORDENES = Map.of(
            "relevancia", Comparator.comparing(ProductoDTO::id),
            "nuevos", Comparator.comparing(ProductoDTO::id).reversed(),
            "precio_asc", Comparator.comparing(ProductoDTO::precioBase).thenComparing(ProductoDTO::id),
            "precio_desc", Comparator.comparing(ProductoDTO::precioBase).reversed().thenComparing(ProductoDTO::id),
            "nombre_asc", Comparator.comparing((ProductoDTO p) -> normalizar(p.nombre())),
            "nombre_desc", Comparator.comparing((ProductoDTO p) -> normalizar(p.nombre())).reversed()
    );

    private static final int MAX_RECOMENDACIONES = 4;

    private final ProductoService productoService;
    private final ResenaRepository resenaRepository;

    @Transactional(readOnly = true)
    public List<ProductoDTO> buscar(FiltroCatalogo filtro) {
        String orden = (filtro.orden() == null || filtro.orden().isBlank())
                ? "relevancia" : filtro.orden().trim().toLowerCase(Locale.ROOT);
        Comparator<ProductoDTO> comparador = ORDENES.get(orden);
        if (comparador == null) {
            throw new IllegalArgumentException("Orden no válido: '" + filtro.orden()
                    + "'. Usa: relevancia, precio_asc, precio_desc, nombre_asc, nombre_desc o nuevos.");
        }
        if (filtro.precioMin() != null && filtro.precioMax() != null
                && filtro.precioMin().compareTo(filtro.precioMax()) > 0) {
            throw new IllegalArgumentException("precioMin no puede ser mayor que precioMax.");
        }

        String texto = normalizar(filtro.texto());
        String genero = normalizar(filtro.genero());

        return productoService.listarTodos().stream()
                .filter(p -> filtro.categoriaId() == null || filtro.categoriaId().equals(p.categoriaId()))
                .filter(p -> genero.isEmpty() || coincideGenero(genero, normalizar(p.genero())))
                .filter(p -> texto.isEmpty() || normalizar(p.nombre()).contains(texto)
                        || normalizar(p.categoriaNombre()).contains(texto))
                .filter(p -> filtro.precioMin() == null || p.precioBase().compareTo(filtro.precioMin()) >= 0)
                .filter(p -> filtro.precioMax() == null || p.precioBase().compareTo(filtro.precioMax()) <= 0)
                .filter(p -> !filtro.soloDisponibles() || estaALaVenta(p))
                .filter(p -> filtro.disponibilidad() == null
                        || filtro.disponibilidad().equals(Boolean.TRUE.equals(p.disponibilidad())))
                .sorted(comparador)
                .toList();
    }

    @Transactional(readOnly = true)
    public PaginaDTO<ProductoDTO> buscarPaginado(FiltroCatalogo filtro, int page, int size) {
        return PaginaDTO.de(buscar(filtro), page, size);
    }

    @Transactional(readOnly = true)
    public ProductoFichaDTO ficha(Long productoId) {
        ProductoDTO producto = productoService.buscarPorId(productoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + productoId));

        Set<String> imagenes = new LinkedHashSet<>();
        if (producto.imagenUrl() != null && !producto.imagenUrl().isBlank()) {
            imagenes.add(producto.imagenUrl());
        }
        producto.variantes().stream()
                .map(ProductoDetalleDTO::imagenUrl)
                .filter(url -> url != null && !url.isBlank())
                .forEach(imagenes::add);

        int stockTotal = stockTotal(producto);
        ResenasResumenDTO resenas = ResenasResumenDTO.de(productoId,
                resenaRepository.findByProductoIdOrderByFechaCreacionDesc(productoId));

        return new ProductoFichaDTO(
                producto,
                List.copyOf(imagenes),
                stockTotal,
                stockTotal <= 0 || !Boolean.TRUE.equals(producto.disponibilidad()),
                resenas,
                recomendar(producto)
        );
    }

    /** "Completa tu outfit": hasta 4 productos disponibles de otras categorías y género compatible. */
    @Transactional(readOnly = true)
    public List<ProductoDTO> recomendar(Long productoId) {
        ProductoDTO base = productoService.buscarPorId(productoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + productoId));
        return recomendar(base);
    }

    private List<ProductoDTO> recomendar(ProductoDTO base) {
        List<ProductoDTO> sugerencias = new ArrayList<>();
        Set<Long> categoriasUsadas = new HashSet<>();
        if (base.categoriaId() != null) {
            categoriasUsadas.add(base.categoriaId());
        }
        for (ProductoDTO p : productoService.listarTodos()) {
            if (Objects.equals(p.id(), base.id()) || !estaALaVenta(p)) continue;
            if (p.categoriaId() != null && categoriasUsadas.contains(p.categoriaId())) continue;
            boolean generoCompatible = "unisex".equals(normalizar(base.genero()))
                    || "unisex".equals(normalizar(p.genero()))
                    || normalizar(base.genero()).equals(normalizar(p.genero()));
            if (!generoCompatible) continue;

            sugerencias.add(p);
            if (p.categoriaId() != null) {
                categoriasUsadas.add(p.categoriaId());
            }
            if (sugerencias.size() >= MAX_RECOMENDACIONES) break;
        }
        return sugerencias;
    }

    public static int stockTotal(ProductoDTO producto) {
        return producto.variantes().stream()
                .map(ProductoDetalleDTO::stock)
                .filter(Objects::nonNull)
                .mapToInt(Integer::intValue)
                .sum();
    }

    private static boolean estaALaVenta(ProductoDTO p) {
        return Boolean.TRUE.equals(p.disponibilidad()) && stockTotal(p) > 0;
    }

    private static boolean coincideGenero(String pedido, String delProducto) {
        if (pedido.equals(delProducto)) {
            return true;
        }
        // Hombre/Mujer incluyen lo Unisex; pedir Unisex devuelve solo Unisex
        return !"unisex".equals(pedido) && "unisex".equals(delProducto);
    }

    /** Minúsculas y sin tildes: "Básico" y "basico" coinciden. */
    static String normalizar(String valor) {
        if (valor == null) {
            return "";
        }
        String sinTildes = Normalizer.normalize(valor.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT);
    }
}
