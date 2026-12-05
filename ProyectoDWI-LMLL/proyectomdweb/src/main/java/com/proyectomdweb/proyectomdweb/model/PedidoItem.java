package com.proyectomdweb.proyectomdweb.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

/*
 * Línea de un pedido: qué prenda (SKU), cuántas unidades y a qué precio se vendió.
 * Guarda una "foto" de los datos del producto (nombre, talla, color, imagen, precio)
 * para que el historial del cliente no cambie si luego se edita o elimina el producto.
 * Coincide con la interfaz PedidoItem del frontend Angular (models/payment.ts).
 */
@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "pedido_items", indexes = {
    @Index(name = "idx_pedido_items_pedido", columnList = "pedido_id")
})
public class PedidoItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    //* Relación: MUCHOS items pertenecen a UN pedido *//
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pedido_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    private Pedido pedido;

    // Referencias al catálogo. FK con ON DELETE SET NULL (las crea AjustesEsquemaInicializador)
    @Column(name = "producto_id")
    private Long productoId;

    @Column(name = "producto_detalle_id")
    private Long productoDetalleId;

    //* Datos copiados del catálogo al momento de la compra *//
    @Column(length = 20)
    private String sku;

    @Column(nullable = false, length = 120)
    private String nombre;

    @Column(length = 255)
    private String imagen;

    @Column(length = 20)
    private String talla;

    @Column(length = 30)
    private String color;

    @Column(nullable = false)
    private Integer cantidad;

    // Precio unitario cobrado (precio base + recargo de talla)
    @Column(name = "precio_unitario", nullable = false, precision = 10, scale = 2)
    private BigDecimal precio;

    // cantidad x precio
    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal subtotal;
}
