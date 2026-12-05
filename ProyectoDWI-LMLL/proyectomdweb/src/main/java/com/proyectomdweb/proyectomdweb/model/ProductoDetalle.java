package com.proyectomdweb.proyectomdweb.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.ColumnDefault;

import java.math.BigDecimal;

/*
 * Variante vendible de un producto (SKU): talla + color + marca con su propio stock.
 * Ej.: "Polo Oversize Nike Adulto Negro" talla M -> SKU POL-OVE-NI02.
 */
@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(of = {"id", "codigo"})
@Table(name = "producto_detalles", indexes = {
    @Index(name = "idx_producto_detalles_producto", columnList = "producto_id"),
    @Index(name = "idx_producto_detalles_stock", columnList = "stock")
})
public class ProductoDetalle {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    //* Relación: MUCHOS detalles pertenecen a UN producto general *//
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "producto_id", nullable = false)
    private Producto producto;

    @Column(name = "nombre_completo", nullable = false, length = 120)
    private String nombreCompleto;

    @Column(unique = true, nullable = false, length = 20)
    private String codigo; // SKU

    @Column(name = "imagen_url", nullable = false, length = 255)
    private String imagenUrl;

    @Column(nullable = false, length = 40)
    private String marca;

    @Column(nullable = false, length = 20)
    private String talla;

    @Column(nullable = false, length = 30)
    private String color;

    @Column(nullable = false, length = 255)
    private String descripcion;

    //* @ColumnDefault crea el DEFAULT en la BD sin usar columnDefinition:
    //* columnDefinition con "default" rompía el ALTER de ddl-auto=update en PostgreSQL *//
    @ColumnDefault("0")
    @Column(nullable = false)
    @Builder.Default
    private Integer stock = 0;

    @Column(name = "precio_base", nullable = false, precision = 10, scale = 2)
    private BigDecimal precioBase;

    // Recargo por talla grande (XL, 36...). Precio final = precioBase + precioAdicional
    @ColumnDefault("0.00")
    @Column(name = "precio_adicional", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal precioAdicional = BigDecimal.ZERO;

    //* Control de Concurrencia: Bloqueo Optimista para prevenir venta de stock fantasma *//
    @Version
    @ColumnDefault("0")
    @Column(name = "version", nullable = false)
    private Long version;

    //* Evita violar NOT NULL si algún flujo envía stock o recargo en null *//
    @PrePersist
    @PreUpdate
    void completarValoresPorDefecto() {
        if (stock == null) {
            stock = 0;
        }
        if (precioAdicional == null) {
            precioAdicional = BigDecimal.ZERO;
        }
    }
}
