package com.proyectomdweb.proyectomdweb.integracion;

import com.jayway.jsonpath.JsonPath;
import com.proyectomdweb.proyectomdweb.model.Categoria;
import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.math.BigDecimal;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Lo que agregó el panel de administración de la SPA:
 * - "ventas de hoy" (ingresosHoy) en GET /api/admin/dashboard;
 * - filtro "disponibilidad" (activos/desactivados) en GET /api/productos/paginado.
 */
class PanelAdminIntegracionTest extends IntegracionApiBase {

    private static final String YAPE_OK = "{\"metodo\":\"YAPE\",\"celular\":\"987654321\",\"codigoAprobacion\":\"123456\"}";

    private BigDecimal leer(String json, String campo) {
        Object valor = JsonPath.read(json, "$." + campo);
        return new BigDecimal(String.valueOf(valor));
    }

    private String dashboard(String token) throws Exception {
        return mockMvc.perform(get("/api/admin/dashboard").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ingresosHoy").isNumber())
                .andReturn().getResponse().getContentAsString();
    }

    @Test
    @DisplayName("ingresosHoy suma la compra cobrada hoy y nunca supera los ingresos del mes")
    void ingresosHoySumaLaCompraDelDia() throws Exception {
        String vendedor = tokenDe("ROLE_VENDEDOR");
        String antes = dashboard(vendedor);

        ProductoDetalle v = crearVariante("100.00", "0.00", 5);
        String cuerpo = "{\"items\":[{\"varianteId\":" + v.getId() + ",\"cantidad\":1}],"
                + "\"cliente\":{\"nombres\":\"Ana\",\"apellidos\":\"Prueba\",\"dni\":\"12345678\","
                + "\"email\":\"ana@test.pe\",\"telefono\":\"987654321\"},"
                + "\"envio\":{\"direccion\":\"Av. Larco 123\",\"distrito\":\"Miraflores\"},"
                + "\"tipoComprobante\":\"BOLETA\",\"pago\":" + YAPE_OK + "}";
        String compra = mockMvc.perform(post("/api/checkout")
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokenDe("ROLE_CLIENTE")))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cuerpo))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        BigDecimal cobrado = leer(compra, "pago.monto");

        String despues = dashboard(vendedor);
        assertEquals(0, leer(antes, "ingresosHoy").add(cobrado).compareTo(leer(despues, "ingresosHoy")),
                "La venta de hoy debe sumarse a ingresosHoy");
        assertTrue(leer(despues, "ingresosHoy").compareTo(leer(despues, "ingresosMesActual")) <= 0,
                "Lo de hoy es parte del mes");
    }

    @Test
    @DisplayName("Al cambiar el precio del producto sus variantes lo siguen y conservan el recargo")
    void editarPrecioActualizaLasVariantes() throws Exception {
        ProductoDetalle v = crearVariante("50.00", "5.00", 3);
        Producto producto = v.getProducto();
        String cuerpo = "{\"nombre\":\"" + producto.getNombre() + "\",\"genero\":\"Unisex\",\"precioBase\":60.00,"
                + "\"disponibilidad\":true,\"categoriaId\":" + producto.getCategoria().getId() + "}";

        mockMvc.perform(put("/api/productos/" + producto.getId())
                        .header(HttpHeaders.AUTHORIZATION, bearer(tokenDe("ROLE_VENDEDOR")))
                        .contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/productos/" + producto.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.precioBase").value(60.00))
                .andExpect(jsonPath("$.variantes[0].precioBase").value(60.00))
                .andExpect(jsonPath("$.variantes[0].precioAdicional").value(5.00))
                .andExpect(jsonPath("$.variantes[0].precioTotal").value(65.00));
    }

    @Test
    @DisplayName("El listado paginado filtra por disponibilidad (activos / desactivados / todos)")
    void paginadoFiltraPorDisponibilidad() throws Exception {
        Categoria categoria = categoriaRepository.save(Categoria.builder().nombre("Cat-" + unico()).build());
        Producto activo = productoRepository.save(Producto.builder().nombre("Activo " + unico()).genero("Unisex")
                .imagenUrl("/img/logo.png").precioBase(new BigDecimal("50.00")).disponibilidad(true)
                .categoria(categoria).build());
        Producto inactivo = productoRepository.save(Producto.builder().nombre("Inactivo " + unico()).genero("Unisex")
                .imagenUrl("/img/logo.png").precioBase(new BigDecimal("60.00")).disponibilidad(false)
                .categoria(categoria).build());
        String base = "/api/productos/paginado?categoriaId=" + categoria.getId();

        mockMvc.perform(get(base + "&disponibilidad=false"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contenido", hasSize(1)))
                .andExpect(jsonPath("$.contenido[0].id").value(inactivo.getId()))
                .andExpect(jsonPath("$.totalElementos").value(1));
        mockMvc.perform(get(base + "&disponibilidad=true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contenido", hasSize(1)))
                .andExpect(jsonPath("$.contenido[0].id").value(activo.getId()));
        mockMvc.perform(get(base))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElementos").value(2));
    }
}
