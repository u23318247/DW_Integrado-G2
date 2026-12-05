package com.proyectomdweb.proyectomdweb.integracion;

import com.jayway.jsonpath.JsonPath;
import com.proyectomdweb.proyectomdweb.model.Cupon;
import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import com.proyectomdweb.proyectomdweb.repository.CuponRepository;
import com.proyectomdweb.proyectomdweb.repository.PedidoRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Compra de punta a punta con la pasarela SIMULADA: cotización con precios de la BD,
 * pedido + pago + descuento de stock + comprobante PDF, rechazos, idempotencia,
 * seguimiento público y entrega con PIN.
 */
class CheckoutIntegracionTest extends IntegracionApiBase {

    private static final String TARJETA_OK = "{\"metodo\":\"TARJETA_CREDITO\",\"numeroTarjeta\":\"4111 1111 1111 1111\","
            + "\"titular\":\"ANA PRUEBA\",\"vencimiento\":\"12/40\",\"cvv\":\"123\"}";
    private static final String TARJETA_RECHAZADA = "{\"metodo\":\"TARJETA_CREDITO\",\"numeroTarjeta\":\"4000000000000002\","
            + "\"titular\":\"ANA PRUEBA\",\"vencimiento\":\"12/40\",\"cvv\":\"123\"}";
    private static final String YAPE_OK = "{\"metodo\":\"YAPE\",\"celular\":\"987654321\",\"codigoAprobacion\":\"123456\"}";

    @Autowired private PedidoRepository pedidoRepository;
    @Autowired private CuponRepository cuponRepository;

    private static String checkout(Long varianteId, int cantidad, String pago, String extra) {
        return "{\"items\":[{\"varianteId\":" + varianteId + ",\"cantidad\":" + cantidad + "}],"
                + "\"cliente\":{\"nombres\":\"Ana\",\"apellidos\":\"Prueba\",\"dni\":\"12345678\","
                + "\"email\":\"ana@test.pe\",\"telefono\":\"987654321\"},"
                + "\"envio\":{\"direccion\":\"Av. Larco 123\",\"distrito\":\"Miraflores\",\"provincia\":\"Lima\",\"departamento\":\"Lima\"},"
                + "\"tipoComprobante\":\"BOLETA\",\"pago\":" + pago + extra + "}";
    }

    private ResultActions comprar(String token, String cuerpo) throws Exception {
        return mockMvc.perform(post("/api/checkout")
                .header(HttpHeaders.AUTHORIZATION, bearer(token))
                .contentType(MediaType.APPLICATION_JSON)
                .content(cuerpo));
    }

    @Test
    @DisplayName("La cotización usa el precio de la BD (base + adicional), suma envío y desglosa el IGV")
    void cotizarUsaPreciosDelServidor() throws Exception {
        ProductoDetalle v = crearVariante("50.00", "5.00", 10);

        mockMvc.perform(post("/api/checkout/cotizar")
                        .contentType(MediaType.APPLICATION_JSON)
                        // "precio" lo ignora el backend: no forma parte del contrato
                        .content("{\"items\":[{\"varianteId\":" + v.getId() + ",\"cantidad\":2,\"precio\":1}],\"distrito\":\"Miraflores\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valido").value(true))
                .andExpect(jsonPath("$.items[0].precioUnitario").value(55.00))
                .andExpect(jsonPath("$.subtotal").value(110.00))
                .andExpect(jsonPath("$.costoEnvio").value(12.00))
                .andExpect(jsonPath("$.total").value(122.00))
                .andExpect(jsonPath("$.opGravada").value(103.39))
                .andExpect(jsonPath("$.igv").value(18.61));
    }

    @Test
    @DisplayName("Compra aprobada: crea pedido PAGADO + boleta, descuenta stock y el cliente descarga el PDF")
    void compraAprobadaDescuentaStockYGeneraComprobante() throws Exception {
        ProductoDetalle v = crearVariante("80.00", "0.00", 5);
        String token = tokenDe("ROLE_CLIENTE");

        String json = comprar(token, checkout(v.getId(), 2, TARJETA_OK, ""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.estado").value("PAGADO"))
                .andExpect(jsonPath("$.pago.estado").value("APROBADO"))
                .andExpect(jsonPath("$.pago.modo").value("SIMULADO"))
                .andExpect(jsonPath("$.pago.medio").value("VISA **** 1111"))
                .andExpect(jsonPath("$.comprobante.serieCorrelativo", startsWith("B001-")))
                .andExpect(jsonPath("$.resumen.total").value(172.00))
                .andExpect(jsonPath("$.codigoEntrega").exists())
                .andReturn().getResponse().getContentAsString();

        assertEquals(3, stockActual(v.getId()), "Debe descontar 2 unidades del stock");

        Integer pedidoId = JsonPath.read(json, "$.pedidoId");
        Integer ventaId = JsonPath.read(json, "$.comprobante.ventaId");
        assertEquals(EstadoPedido.PAGADO, pedidoRepository.findById(pedidoId.longValue()).orElseThrow().getEstado());

        mockMvc.perform(get("/api/mis-pedidos").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(pedidoId))
                .andExpect(jsonPath("$[0].codigoSeguimiento", startsWith("LMLL-")))
                .andExpect(jsonPath("$[0].items[0].varianteId").value(v.getId()))
                .andExpect(jsonPath("$[0].items[0].cantidad").value(2))
                .andExpect(jsonPath("$[0].items[0].precio").value(80.00))
                .andExpect(jsonPath("$[0].cantidadPrendas").value(2))
                .andExpect(jsonPath("$[0].comprobante.ventaId").value(ventaId));

        byte[] pdf = mockMvc.perform(get("/api/comprobantes/" + ventaId + "/pdf")
                        .header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, startsWith("attachment")))
                .andReturn().getResponse().getContentAsByteArray();
        assertTrue(new String(pdf, 0, 5, StandardCharsets.US_ASCII).startsWith("%PDF"), "Debe ser un PDF");

        // Otro cliente no puede ver ni el pedido ni el comprobante
        String otro = tokenDe("ROLE_CLIENTE");
        mockMvc.perform(get("/api/comprobantes/" + ventaId + "/pdf").header(HttpHeaders.AUTHORIZATION, bearer(otro)))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/mis-pedidos/" + pedidoId).header(HttpHeaders.AUTHORIZATION, bearer(otro)))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Pago rechazado por la pasarela: 402, no se crea pedido y el stock no cambia")
    void pagoRechazadoNoCreaPedidoNiTocaStock() throws Exception {
        ProductoDetalle v = crearVariante("80.00", "0.00", 5);
        String token = tokenDe("ROLE_CLIENTE");
        long pedidosAntes = pedidoRepository.count();

        comprar(token, checkout(v.getId(), 2, TARJETA_RECHAZADA, ""))
                .andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.status").value(402))
                .andExpect(jsonPath("$.error").value("Pago rechazado"));

        assertEquals(5, stockActual(v.getId()));
        assertEquals(pedidosAntes, pedidoRepository.count());
    }

    @Test
    @DisplayName("Stock insuficiente: 409 y nada se cobra")
    void stockInsuficienteResponde409() throws Exception {
        ProductoDetalle v = crearVariante("80.00", "0.00", 1);
        comprar(tokenDe("ROLE_CLIENTE"), checkout(v.getId(), 3, YAPE_OK, ""))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", startsWith("No se puede completar la compra")));
        assertEquals(1, stockActual(v.getId()));
    }

    @Test
    @DisplayName("Sin sesión no se puede comprar (401)")
    void comprarSinSesionResponde401() throws Exception {
        ProductoDetalle v = crearVariante("80.00", "0.00", 5);
        mockMvc.perform(post("/api/checkout").contentType(MediaType.APPLICATION_JSON)
                        .content(checkout(v.getId(), 1, YAPE_OK, "")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Reenviar la misma idempotencyKey devuelve el mismo pedido y no cobra ni descuenta dos veces")
    void idempotencia() throws Exception {
        ProductoDetalle v = crearVariante("40.00", "0.00", 10);
        String token = tokenDe("ROLE_CLIENTE");
        String cuerpo = checkout(v.getId(), 1, YAPE_OK, ",\"idempotencyKey\":\"clave-" + unico() + "\"");

        String primero = comprar(token, cuerpo).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String segundo = comprar(token, cuerpo).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();

        assertEquals((Integer) JsonPath.read(primero, "$.pedidoId"), (Integer) JsonPath.read(segundo, "$.pedidoId"));
        assertEquals(9, stockActual(v.getId()));
    }

    @Test
    @DisplayName("El cupón se valida en el servidor y descuenta del total")
    void cuponAplicado() throws Exception {
        ProductoDetalle v = crearVariante("100.00", "0.00", 10);
        String codigo = "T" + unico();
        cuponRepository.save(Cupon.builder().codigo(codigo).porcentajeDescuento(new BigDecimal("10"))
                .montoMinimo(BigDecimal.ZERO).activo(true).fechaExpiracion(LocalDate.now().plusDays(5))
                .usosMaximos(10).usosActuales(0).build());

        comprar(tokenDe("ROLE_CLIENTE"), checkout(v.getId(), 1, YAPE_OK, ",\"cuponCodigo\":\"" + codigo + "\""))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.resumen.descuento").value(10.00))
                .andExpect(jsonPath("$.resumen.total").value(102.00)); // 100 - 10 + 12 de envío

        assertEquals(1, cuponRepository.findByCodigoIgnoreCase(codigo).orElseThrow().getUsosActuales());
    }

    @Test
    @DisplayName("Cancelar un pedido pagado devuelve sus prendas al stock; un pedido cancelado ya no cambia")
    void cancelarDevuelveStock() throws Exception {
        ProductoDetalle v = crearVariante("70.00", "0.00", 6);
        String json = comprar(tokenDe("ROLE_CLIENTE"), checkout(v.getId(), 4, YAPE_OK, ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Integer pedidoId = JsonPath.read(json, "$.pedidoId");
        assertEquals(2, stockActual(v.getId()));

        String vendedor = tokenDe("ROLE_VENDEDOR");
        mockMvc.perform(patch("/api/admin/pedidos/" + pedidoId + "/estado").header(HttpHeaders.AUTHORIZATION, bearer(vendedor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"estado\":\"CANCELADO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CANCELADO"))
                .andExpect(jsonPath("$.items[0].cantidad").value(4));
        assertEquals(6, stockActual(v.getId()), "Debe devolver las 4 unidades al stock");

        mockMvc.perform(patch("/api/admin/pedidos/" + pedidoId + "/estado").header(HttpHeaders.AUTHORIZATION, bearer(vendedor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"estado\":\"ENVIADO\"}"))
                .andExpect(status().isConflict());
        assertEquals(6, stockActual(v.getId()));
    }

    @Test
    @DisplayName("Seguimiento público sin datos sensibles y entrega con el PIN del cliente")
    void seguimientoYEntregaConPin() throws Exception {
        ProductoDetalle v = crearVariante("60.00", "0.00", 5);
        String cliente = tokenDe("ROLE_CLIENTE");
        String json = comprar(cliente, checkout(v.getId(), 1, YAPE_OK, ""))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Integer pedidoId = JsonPath.read(json, "$.pedidoId");
        String codigo = JsonPath.read(json, "$.codigoSeguimiento");
        String pin = JsonPath.read(json, "$.codigoEntrega");

        mockMvc.perform(get("/api/seguimiento/" + codigo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("PAGADO"))
                .andExpect(jsonPath("$.cliente").value("Usuaria P."))
                .andExpect(jsonPath("$.codigoEntrega").doesNotExist())
                .andExpect(jsonPath("$.direccionEnvio").doesNotExist());
        // El id interno no sirve como código: el seguimiento no se puede adivinar
        mockMvc.perform(get("/api/seguimiento/" + pedidoId)).andExpect(status().isNotFound());

        String repartidor = tokenDe("ROLE_REPARTIDOR");
        // El cliente no puede cambiar estados desde administración
        mockMvc.perform(patch("/api/admin/pedidos/" + pedidoId + "/estado").header(HttpHeaders.AUTHORIZATION, bearer(cliente))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"estado\":\"ENVIADO\"}"))
                .andExpect(status().isForbidden());
        // El repartidor no puede marcar ENTREGADO sin PIN
        mockMvc.perform(patch("/api/admin/pedidos/" + pedidoId + "/estado").header(HttpHeaders.AUTHORIZATION, bearer(repartidor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"estado\":\"ENTREGADO\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/admin/pedidos/" + pedidoId + "/estado").header(HttpHeaders.AUTHORIZATION, bearer(repartidor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"estado\":\"ENVIADO\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENVIADO"))
                .andExpect(jsonPath("$.codigoEntrega").doesNotExist());
        String pinErroneo = "0000".equals(pin) ? "1111" : "0000";
        mockMvc.perform(post("/api/admin/pedidos/" + pedidoId + "/entregar").header(HttpHeaders.AUTHORIZATION, bearer(repartidor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"" + pinErroneo + "\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/admin/pedidos/" + pedidoId + "/entregar").header(HttpHeaders.AUTHORIZATION, bearer(repartidor))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"pin\":\"" + pin + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"));

        mockMvc.perform(get("/api/seguimiento/" + codigo))
                .andExpect(jsonPath("$.estado").value("ENTREGADO"));
    }
}
