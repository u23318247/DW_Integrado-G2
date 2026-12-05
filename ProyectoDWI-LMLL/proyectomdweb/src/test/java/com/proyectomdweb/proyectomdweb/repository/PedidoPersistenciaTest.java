package com.proyectomdweb.proyectomdweb.repository;

import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.Pedido;
import com.proyectomdweb.proyectomdweb.model.PedidoItem;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

/*
 * Pruebas de persistencia de pedidos: líneas (pedido_items) en cascada,
 * valores por defecto y código de seguimiento. Corre sobre H2 embebida.
 */
@DataJpaTest
class PedidoPersistenciaTest {

    @Autowired private PedidoRepository     pedidoRepository;
    @Autowired private PedidoItemRepository itemRepository;
    @Autowired private TestEntityManager    em;

    @Test
    @DisplayName("Guardar el pedido guarda sus items en cascada y se leen en orden")
    void guardaItemsEnCascada() {
        Pedido pedido = pedido();
        pedido.agregarItem(item("POL-OVE-NI02", 2, "49.90"));
        pedido.agregarItem(item("ZAP-URB-NI01", 1, "149.90"));
        pedidoRepository.saveAndFlush(pedido);
        em.clear();

        Pedido leido = pedidoRepository.findConItemsById(pedido.getId()).orElseThrow();
        assertEquals(2, leido.getItems().size());
        assertEquals("POL-OVE-NI02", leido.getItems().get(0).getSku());
        assertEquals(2, itemRepository.countByPedidoId(pedido.getId()));
    }

    @Test
    @DisplayName("Al insertar se completan estado, fecha y un código de seguimiento único")
    void completaValoresPorDefecto() {
        Pedido pedido = pedido();
        pedido.setEstado(null);
        pedidoRepository.saveAndFlush(pedido);

        assertEquals(EstadoPedido.PENDIENTE, pedido.getEstado());
        assertNotNull(pedido.getFechaCreacion());
        assertTrue(pedido.getCodigoSeguimiento().matches("LMLL-[2-9A-Z]{8}"), pedido.getCodigoSeguimiento());
        assertTrue(pedidoRepository.findByCodigoSeguimiento(pedido.getCodigoSeguimiento()).isPresent());
    }

    @Test
    @DisplayName("El código de seguimiento no se puede repetir")
    void codigoSeguimientoUnico() {
        Pedido primero = pedido();
        primero.setCodigoSeguimiento("LMLL-ABCDEFGH");
        pedidoRepository.saveAndFlush(primero);

        Pedido segundo = pedido();
        segundo.setCodigoSeguimiento("LMLL-ABCDEFGH");
        assertThrows(DataIntegrityViolationException.class, () -> pedidoRepository.saveAndFlush(segundo));
    }

    @Test
    @DisplayName("Eliminar un pedido elimina también sus items")
    void eliminaItemsConElPedido() {
        Pedido pedido = pedido();
        pedido.agregarItem(item("POL-OVE-NI02", 1, "49.90"));
        pedidoRepository.saveAndFlush(pedido);

        pedidoRepository.delete(pedido);
        pedidoRepository.flush();

        assertEquals(0, itemRepository.count());
    }

    private Pedido pedido() {
        Pedido pedido = new Pedido();
        pedido.setUsuarioId(1L);
        pedido.setTotal(new BigDecimal("249.70"));
        pedido.setCodigoEntrega("4821");
        return pedido;
    }

    private PedidoItem item(String sku, int cantidad, String precio) {
        BigDecimal unitario = new BigDecimal(precio);
        return PedidoItem.builder()
                .sku(sku)
                .nombre("Prenda " + sku)
                .imagen("/img/productos/polo-oversize.jpg")
                .talla("M")
                .color("Negro")
                .cantidad(cantidad)
                .precio(unitario)
                .subtotal(unitario.multiply(BigDecimal.valueOf(cantidad)))
                .build();
    }
}
