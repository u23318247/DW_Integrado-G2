package com.proyectomdweb.proyectomdweb.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.ToString;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@Entity
@Table(name = "pedidos", indexes = {
    // "Mis pedidos" filtra por usuario; el panel de pedidos filtra/cuenta por estado
    @Index(name = "idx_pedidos_usuario", columnList = "usuario_id"),
    @Index(name = "idx_pedidos_estado", columnList = "estado")
})
public class Pedido {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // FK a usuarios(id): la crea AjustesEsquemaInicializador (fk_pedidos_usuario)
    @Column(name = "usuario_id", nullable = false)
    private Long usuarioId;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal total;

    @Enumerated(EnumType.STRING)
    @ColumnDefault("'PENDIENTE'")
    @Column(nullable = false, length = 20)
    private EstadoPedido estado = EstadoPedido.PENDIENTE;

    @Column(name = "codigo_entrega", length = 10)
    private String codigoEntrega; // PIN o código secreto para validar entrega

    @Column(name = "direccion_envio", length = 255)
    private String direccionEnvio;

    @Column(name = "telefono_contacto", length = 20)
    private String telefonoContacto;

    // Fecha en que se registró el pedido (la pone Hibernate al insertar)
    @CreationTimestamp
    @ColumnDefault("CURRENT_TIMESTAMP")
    @Column(name = "fecha_creacion", updatable = false)
    private LocalDateTime fechaCreacion;

    //* Código público para consultar el seguimiento sin exponer el id (ej. LMLL-7K3F9Q2M).
    //* Se genera solo al insertar el pedido; es único (índice UNIQUE en la BD) *//
    @Column(name = "codigo_seguimiento", unique = true, length = 20, updatable = false)
    private String codigoSeguimiento;

    //* Líneas del pedido (lo que el cliente compró). Se guardan en CASCADA con el pedido.
    //* @JsonIgnore: la API no serializa la colección LAZY directamente; el backend arma el DTO *//
    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private List<PedidoItem> items = new ArrayList<>();

    //* Mantiene sincronizados ambos lados de la relación bidireccional *//
    public void agregarItem(PedidoItem item) {
        items.add(item);
        item.setPedido(this);
    }

    private static final SecureRandom ALEATORIO = new SecureRandom();
    // Sin 0/O ni 1/I/L para que el cliente no se confunda al dictarlo o escribirlo
    private static final String ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    @PrePersist
    void completarValoresPorDefecto() {
        if (estado == null) {
            estado = EstadoPedido.PENDIENTE;
        }
        if (codigoSeguimiento == null || codigoSeguimiento.isBlank()) {
            StringBuilder codigo = new StringBuilder("LMLL-");
            for (int i = 0; i < 8; i++) {
                codigo.append(ALFABETO_CODIGO.charAt(ALEATORIO.nextInt(ALFABETO_CODIGO.length())));
            }
            codigoSeguimiento = codigo.toString();
        }
    }
}
