package com.proyectomdweb.proyectomdweb.repository;

import com.proyectomdweb.proyectomdweb.model.PedidoItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PedidoItemRepository extends JpaRepository<PedidoItem, Long> {

    // Líneas de un pedido en el orden en que se agregaron
    List<PedidoItem> findByPedidoIdOrderByIdAsc(Long pedidoId);

    long countByPedidoId(Long pedidoId);
}
