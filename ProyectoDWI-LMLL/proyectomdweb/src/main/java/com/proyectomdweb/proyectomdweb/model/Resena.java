package com.proyectomdweb.proyectomdweb.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "resenas", indexes = {
    @Index(name = "idx_resenas_producto", columnList = "producto_id")
})
public class Resena {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // FK a productos(id) con ON DELETE CASCADE: la crea AjustesEsquemaInicializador
    @Column(name = "producto_id", nullable = false)
    private Long productoId;

    @Column(nullable = false, length = 80)
    private String autor;

    // De 1 a 5 estrellas (CHECK en la BD: AjustesEsquemaInicializador)
    @Column(nullable = false)
    private Integer calificacion;

    @Column(nullable = false, length = 500)
    private String comentario;

    @Column(name = "fecha_creacion", nullable = false)
    private LocalDateTime fechaCreacion;
}
