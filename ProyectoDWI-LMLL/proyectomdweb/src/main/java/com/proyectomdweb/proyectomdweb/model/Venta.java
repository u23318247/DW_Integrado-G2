package com.proyectomdweb.proyectomdweb.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Entity
@Table(name = "ventas", indexes = {
    // Reportes de ingresos por rango de fechas (panel de administración)
    @Index(name = "idx_ventas_fecha_emision", columnList = "fecha_emision")
})
public class Venta {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    //* Relación OneToOne porque pedido_id es UNIQUE (un pedido tiene un solo comprobante).
    //* Se deja EAGER (por defecto) porque casi siempre se necesitan los datos del pedido,
    //* incluso en el envío asíncrono de correos (fuera de la transacción) *//
    @OneToOne
    @JoinColumn(name = "pedido_id", nullable = false, unique = true)
    private Pedido pedido;

    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_comprobante", nullable = false, length = 20)
    private TipoComprobante tipoComprobante;

    // Ej.: B001-000145 (boleta) o F001-000012 (factura). No se puede repetir.
    @Column(name = "serie_correlativo", nullable = false, unique = true, length = 20)
    private String serieCorrelativo;

    @Enumerated(EnumType.STRING)
    @Column(name = "metodo_pago", nullable = false, length = 30)
    private MetodoPago metodoPago;

    @Column(name = "fecha_emision")
    private LocalDateTime fechaEmision;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal subtotal;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal igv;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal total;
}
