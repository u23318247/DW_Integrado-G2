package com.proyectomdweb.proyectomdweb.repository;

import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.Pedido;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PedidoRepository extends JpaRepository<Pedido, Long> {
    long countByEstado(EstadoPedido estado);

    List<Pedido> findByUsuarioIdOrderByIdDesc(Long usuarioId);

    List<Pedido> findAllByOrderByIdDesc();

    // Trae el pedido junto con sus líneas (items) en una sola consulta
    @EntityGraph(attributePaths = "items")
    Optional<Pedido> findConItemsById(Long id);

    // Seguimiento público por código (LMLL-XXXXXXXX), usa el índice UNIQUE de codigo_seguimiento
    Optional<Pedido> findByCodigoSeguimiento(String codigoSeguimiento);
}
