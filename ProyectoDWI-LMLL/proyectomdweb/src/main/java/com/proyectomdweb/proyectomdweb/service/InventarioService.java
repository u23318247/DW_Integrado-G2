package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.InventarioItemDTO;
import com.proyectomdweb.proyectomdweb.dtos.ReabastecerRequest;
import com.proyectomdweb.proyectomdweb.dtos.VarianteRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Inventario por variante (SKU): consulta de stock, stock crítico, reabastecimiento y alta de variantes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InventarioService {

    /** Umbral por defecto de "stock crítico" (alerta del dashboard). */
    public static final int UMBRAL_CRITICO = 25;

    private final ProductoDetalleRepository productoDetalleRepository;
    private final ProductoRepository productoRepository;
    private final ProductoService productoService;

    /**
     * Variantes ordenadas por stock ascendente (lo más urgente primero).
     * @param soloCriticas true = solo stock <= umbral
     * @param texto        filtra por SKU, nombre del producto, talla o color
     */
    @Transactional(readOnly = true)
    public List<InventarioItemDTO> listar(int umbral, boolean soloCriticas, String texto, Long productoId) {
        String filtro = texto == null ? "" : texto.trim().toLowerCase(Locale.ROOT);
        return productoDetalleRepository.findAllConProductoOrdenadoPorStock().stream()
                .map(d -> InventarioItemDTO.de(d, umbral))
                .filter(i -> !soloCriticas || i.critico())
                .filter(i -> productoId == null || productoId.equals(i.productoId()))
                .filter(i -> filtro.isEmpty() || contiene(i, filtro))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InventarioItemDTO> stockCritico(int umbral, int maximo) {
        return productoDetalleRepository.findByStockLessThanEqualOrderByStockAsc(umbral).stream()
                .limit(maximo)
                .map(d -> InventarioItemDTO.de(d, umbral))
                .toList();
    }

    /** Suma unidades a una variante (con reintento ante bloqueo optimista, en ProductoService). */
    @Transactional
    public InventarioItemDTO reabastecer(Long detalleId, ReabastecerRequest request) {
        String proveedor = (request.proveedor() == null || request.proveedor().isBlank())
                ? "Proveedor local" : request.proveedor().trim();
        productoService.reabastecerStock(detalleId, request.cantidad(), proveedor);
        ProductoDetalle detalle = productoDetalleRepository.findById(detalleId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Variante no encontrada con ID: " + detalleId));
        log.info("[INVENTARIO] +{} unidades a {} (proveedor: {}). Stock actual: {}",
                request.cantidad(), detalle.getCodigo(), proveedor, detalle.getStock());
        return InventarioItemDTO.de(detalle, UMBRAL_CRITICO);
    }

    @Transactional
    public InventarioItemDTO agregarVariante(Long productoId, VarianteRequest request) {
        Producto producto = productoRepository.findById(productoId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + productoId));

        Set<String> codigosExistentes = new HashSet<>(productoDetalleRepository.findAllCodigos());
        String sku = (request.sku() == null || request.sku().isBlank())
                ? generarSku(productoId, codigosExistentes)
                : request.sku().trim().toUpperCase(Locale.ROOT);
        if (codigosExistentes.contains(sku)) {
            throw ApiException.conflicto("Ya existe una variante con el SKU " + sku + ".");
        }

        String talla = request.talla().trim();
        String color = request.color().trim();
        ProductoDetalle variante = ProductoDetalle.builder()
                .nombreCompleto(recortar(producto.getNombre() + " " + talla + " " + color, 120))
                .codigo(sku)
                .imagenUrl(textoODefecto(request.imagenUrl(), producto.getImagenUrl()))
                .marca(textoODefecto(request.marca(), "LMLL"))
                .talla(talla)
                .color(color)
                .descripcion(textoODefecto(request.descripcion(), producto.getNombre()))
                .stock(request.stock())
                .precioBase(producto.getPrecioBase())
                .precioAdicional(request.precioAdicional() != null ? request.precioAdicional() : BigDecimal.ZERO)
                .build();
        producto.agregarVariante(variante);
        productoDetalleRepository.save(variante);
        return InventarioItemDTO.de(variante, UMBRAL_CRITICO);
    }

    private static String generarSku(Long productoId, Set<String> existentes) {
        String sku;
        do {
            sku = "P" + productoId + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase(Locale.ROOT);
        } while (existentes.contains(sku));
        return sku;
    }

    private static boolean contiene(InventarioItemDTO i, String filtro) {
        return (i.sku() != null && i.sku().toLowerCase(Locale.ROOT).contains(filtro))
                || (i.producto() != null && i.producto().toLowerCase(Locale.ROOT).contains(filtro))
                || (i.talla() != null && i.talla().toLowerCase(Locale.ROOT).equals(filtro))
                || (i.color() != null && i.color().toLowerCase(Locale.ROOT).contains(filtro));
    }

    private static String textoODefecto(String valor, String porDefecto) {
        return (valor == null || valor.isBlank()) ? porDefecto : valor.trim();
    }

    private static String recortar(String valor, int max) {
        return valor.length() <= max ? valor : valor.substring(0, max);
    }
}
