package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.ProductoDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoDetalleDTO;
import com.proyectomdweb.proyectomdweb.dtos.ProductoResumenProjection;
import com.proyectomdweb.proyectomdweb.mapper.ProductoMapper;
import com.proyectomdweb.proyectomdweb.model.Categoria;
import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.repository.CategoriaRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;

@Service
@RequiredArgsConstructor
public class ProductoServiceIm implements ProductoService {
    
    private final ProductoRepository        productoRepository;
    private final ProductoMapper            productoMapper; 
    private final CategoriaRepository       categoriaRepository;
    private final ProductoDetalleRepository  productoDetalleRepository;

    private static final String IMAGEN_POR_DEFECTO = "/img/logo.png";
    
    @Override
    @Transactional(readOnly = true)
    public List<ProductoDTO> listarTodos() {
        return productoRepository.findAllConCategoria()
                .stream()
                .map(productoMapper::toDto)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ProductoResumenProjection> listarPaginado(Long categoriaId, String texto, Pageable pageable) {
        String filtroTexto = (texto != null && !texto.isBlank()) ? texto.trim() : "";
        return productoRepository.findResumenPaginado(categoriaId, filtroTexto, pageable);
    }
    
    @Override
    @Transactional(readOnly = true)
    public Optional<ProductoDTO> buscarPorId(Long id) {
        return productoRepository.findByIdConCategoria(id)
                .map(productoMapper::toDto);
    }
    
    @Override
    @Transactional
    public ProductoDTO guardar(ProductoDTO productoDto) {
        // 1. Validaciones usan los métodos del record 
        if (productoDto.nombre() == null || productoDto.nombre().isBlank()) {
            throw new IllegalArgumentException("El nombre del producto es obligatorio.");
        }
        if (productoDto.precioBase() == null || productoDto.precioBase().compareTo(java.math.BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El precio debe ser mayor a cero.");
        }

        // 2. Se busca la categoría en la BD usando el ID que viene en el DTO
        Categoria categoria = null;
        if (productoDto.categoriaId() != null) {
            categoria = categoriaRepository.findById(productoDto.categoriaId())
                    .orElseThrow(() -> new IllegalArgumentException("La categoría seleccionada no existe."));
        } else {
            throw new IllegalArgumentException("Debe seleccionar una categoría.");
        }
        // Sin imagen se usa el logo de la tienda (la columna imagen_url es obligatoria)
        if (productoDto.imagenUrl() == null || productoDto.imagenUrl().isBlank()) {
            productoDto = new ProductoDTO(productoDto.id(), productoDto.nombre(), productoDto.genero(),
                    IMAGEN_POR_DEFECTO, productoDto.precioBase(), productoDto.disponibilidad(),
                    productoDto.categoriaId(), productoDto.categoriaNombre(), productoDto.tallas(),
                    productoDto.colores(), productoDto.variantes());
        }
        final ProductoDTO datos = productoDto;
        Producto productoGuardado;

        // 3. Lógica de Creacion y Actualización
        if (productoDto.id() == null) {
            // Si es NUEVO: Usa el mapper para convertir el DTO a Entidad
            Producto nuevoProducto = productoMapper.toEntity(productoDto, categoria);
            productoGuardado = productoRepository.save(nuevoProducto);
        } else {
            // Si es ACTUALIZACIÓN: Busca la entidad real en la BD
            Producto existente = productoRepository.findById(datos.id())
                    .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con id: " + datos.id()));

            // Actualiza los datos de la entidad con la información fresca del DTO
            existente.setNombre(productoDto.nombre());
            existente.setGenero(productoDto.genero());
            existente.setImagenUrl(productoDto.imagenUrl());
            // Cada variante guarda su propio precio base (precio de venta = base + adicional):
            // si cambia el precio del producto, sus variantes lo siguen y conservan su recargo.
            if (existente.getPrecioBase() == null
                    || existente.getPrecioBase().compareTo(productoDto.precioBase()) != 0) {
                if (existente.getVariantes() != null) {
                    existente.getVariantes().forEach(v -> v.setPrecioBase(datos.precioBase()));
                }
            }
            existente.setPrecioBase(productoDto.precioBase());
            existente.setDisponibilidad(productoDto.disponibilidad());
            existente.setCategoria(categoria);

            if (productoDto.variantes() != null && !productoDto.variantes().isEmpty()) {
                for (ProductoDetalleDTO vDto : productoDto.variantes()) {
                    ProductoDetalle detalle = ProductoDetalle.builder()
                            .nombreCompleto(vDto.nombreCompleto() != null ? vDto.nombreCompleto() : productoDto.nombre())
                            .codigo(vDto.sku())
                            .imagenUrl(vDto.imagenUrl() != null ? vDto.imagenUrl() : productoDto.imagenUrl())
                            .marca(vDto.marca() != null ? vDto.marca() : "LMLL")
                            .talla(vDto.talla() != null ? vDto.talla() : "M")
                            .color(vDto.color() != null ? vDto.color() : "Negro")
                            .descripcion(vDto.descripcion() != null ? vDto.descripcion() : productoDto.nombre())
                            .stock(vDto.stock() != null ? vDto.stock() : 0)
                            .precioBase(vDto.precioBase() != null ? vDto.precioBase() : productoDto.precioBase())
                            .precioAdicional(vDto.precioAdicional() != null ? vDto.precioAdicional() : java.math.BigDecimal.ZERO)
                            .build();
                    existente.agregarVariante(detalle);
                }
            }

            productoGuardado = productoRepository.save(existente);
        }
        
        // 4. Mapea la entidad guardada de vuelta a DTO para devolverla al controlador
        return productoMapper.toDto(productoGuardado);
    }
    
    @Override
    @Transactional
    public void eliminar(Long id) {
        if (!productoRepository.existsById(id)) {
            throw new RuntimeException("No se puede eliminar: el producto no existe.");
        }
        productoRepository.deleteById(id);
    }
    
    @Override
    @Transactional(readOnly = true)
    public List<ProductoDTO> buscarPorCategoriaId(Long categoriaId) {
        return productoRepository.findByCategoriaId(categoriaId)
                .stream().map(productoMapper::toDto).toList();
    }
    
    @Override
    @Transactional(readOnly = true)
    public List<ProductoDTO> buscarPorNombre(String nombre) {
        return productoRepository.findByNombreContainingIgnoreCase(nombre)
                .stream().map(productoMapper::toDto).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductoDTO> filtrar(String genero, Long categoriaId) {
        Long idBusqueda = (categoriaId == null || categoriaId == 0) ? null : categoriaId;
        return productoRepository.filtrarPorGeneroYCategoria(genero, idBusqueda)
                .stream().map(productoMapper::toDto).toList();
    }
    
    @Override
    @Transactional(readOnly = true)
    public Producto obtenerEntidadPorId(Long id) {
        return productoRepository.findById(id)
                .orElseThrow(() -> new RecursoNoEncontradoException("Producto no encontrado con ID: " + id));
    }

    @Override
    @Transactional
    public void reabastecerStock(Long detalleId, Integer cantidad, String proveedor) {
        int intentos = 0;
        while (true) {
            try {
                ProductoDetalle detalle = productoDetalleRepository.findById(detalleId)
                        .orElseThrow(() -> new RecursoNoEncontradoException("Detalle de producto no encontrado con ID: " + detalleId));
                int stockActual = (detalle.getStock() != null) ? detalle.getStock() : 0;
                detalle.setStock(stockActual + cantidad);
                productoDetalleRepository.save(detalle);
                return;
            } catch (ObjectOptimisticLockingFailureException ex) {
                intentos++;
                if (intentos >= 3) {
                    throw ex;
                }
                try {
                    Thread.sleep(100L * intentos);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw ex;
                }
            }
        }
    }

    @Override
    @Transactional(readOnly = true)
    public List<ProductoDetalle> obtenerProductosStockCritico(int limite) {
        return productoDetalleRepository.findByStockLessThanEqualOrderByStockAsc(limite);
    }
}