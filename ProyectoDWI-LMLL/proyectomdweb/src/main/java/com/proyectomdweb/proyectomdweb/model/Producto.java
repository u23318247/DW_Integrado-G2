package com.proyectomdweb.proyectomdweb.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.ColumnDefault;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "productos", indexes = {
    // El catálogo se filtra casi siempre por categoría y/o género
    @Index(name = "idx_productos_categoria", columnList = "categoria_id"),
    @Index(name = "idx_productos_genero", columnList = "genero")
})
public class Producto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    //* Relación: MUCHOS productos pertenecen a UNA categoría (obligatoria) *//
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "categoria_id", nullable = false) // Esta es la llave foránea
    private Categoria categoria;

    @Column(nullable = false, length = 120)
    private String nombre;

    // Valores usados: "Hombre", "Mujer", "Unisex"
    @Column(nullable = false, length = 20)
    private String genero;

    // URL absoluta (https://...) o ruta de la carpeta static (/img/productos/...)
    @Column(name = "imagen_url", nullable = false, length = 255)
    private String imagenUrl;

    @Column(name = "precio_base", nullable = false, precision = 10, scale = 2)
    private BigDecimal precioBase;

    //* @ColumnDefault reemplaza a columnDefinition = "boolean default true" (rompía ddl-auto=update) *//
    @ColumnDefault("true")
    @Column(nullable = false)
    @Builder.Default
    private Boolean disponibilidad = true;

    //* Relación: UN producto tiene MUCHOS detalles (variantes) *//
    @OneToMany(mappedBy = "producto", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @ToString.Exclude
    private List<ProductoDetalle> variantes;

    //* Mantiene sincronizados ambos lados de la relación bidireccional *//
    public void agregarVariante(ProductoDetalle variante) {
        if (variantes == null) {
            variantes = new ArrayList<>();
        }
        variantes.add(variante);
        variante.setProducto(this);
    }

    //* Al quitarla de la lista, orphanRemoval la elimina de la BD *//
    public void quitarVariante(ProductoDetalle variante) {
        if (variantes != null && variantes.remove(variante)) {
            variante.setProducto(null);
        }
    }

    //* Si alguien envía disponibilidad = null se guarda el mismo valor por defecto que tiene la BD *//
    @PrePersist
    @PreUpdate
    void completarValoresPorDefecto() {
        if (disponibilidad == null) {
            disponibilidad = true;
        }
    }
}
