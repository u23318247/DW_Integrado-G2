package com.proyectomdweb.proyectomdweb.integracion;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Seguridad de la API (401/403 en JSON, roles) y hosting de la SPA Angular desde Spring.
 */
class SeguridadYSpaIntegracionTest extends IntegracionApiBase {

    //*-- 401 / 403 --*//

    @Test
    @DisplayName("Sin token, una ruta protegida responde 401 con el error uniforme en JSON")
    void sinTokenResponde401() throws Exception {
        mockMvc.perform(get("/api/mis-pedidos"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("No autenticado"))
                .andExpect(jsonPath("$.message").exists())
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.path").value("/api/mis-pedidos"));
    }

    @Test
    @DisplayName("Un token inválido se trata como anónimo: 401 (y no redirige a ningún login)")
    void tokenInvalidoResponde401() throws Exception {
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, "Bearer no.es.un.jwt"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist(HttpHeaders.LOCATION));
    }

    @Test
    @DisplayName("Con token de CLIENTE, el panel de administración responde 403 en JSON")
    void clienteEnAdminResponde403() throws Exception {
        String cliente = tokenDe("ROLE_CLIENTE");
        mockMvc.perform(get("/api/admin/dashboard").header(HttpHeaders.AUTHORIZATION, bearer(cliente)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.error").value("Acceso denegado"));
        mockMvc.perform(post("/api/productos").header(HttpHeaders.AUTHORIZATION, bearer(cliente))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Matriz de roles: ADMIN todo; VENDEDOR sin ingresos; ALMACENERO inventario; REPARTIDOR pedidos")
    void matrizDeRoles() throws Exception {
        String admin = tokenDe("ROLE_ADMIN");
        String vendedor = tokenDe("ROLE_VENDEDOR");
        String almacenero = tokenDe("ROLE_ALMACENERO");
        String repartidor = tokenDe("ROLE_REPARTIDOR");

        mockMvc.perform(get("/api/admin/dashboard").header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pedidosPorEstado.PAGADO").exists());
        mockMvc.perform(get("/api/admin/ingresos").header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.puntos.length()").value(12));

        mockMvc.perform(get("/api/admin/dashboard").header(HttpHeaders.AUTHORIZATION, bearer(vendedor)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/ingresos").header(HttpHeaders.AUTHORIZATION, bearer(vendedor)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/inventario").header(HttpHeaders.AUTHORIZATION, bearer(almacenero)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/admin/dashboard").header(HttpHeaders.AUTHORIZATION, bearer(almacenero)))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/pedidos").header(HttpHeaders.AUTHORIZATION, bearer(repartidor)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contenido").isArray());
        mockMvc.perform(get("/api/admin/inventario").header(HttpHeaders.AUTHORIZATION, bearer(repartidor)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Rutas públicas: catálogo, configuración de pagos y login sin token")
    void rutasPublicas() throws Exception {
        mockMvc.perform(get("/api/productos")).andExpect(status().isOk());
        mockMvc.perform(get("/api/categorias")).andExpect(status().isOk());
        mockMvc.perform(get("/api/pagos/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.modo").value("SIMULADO"));
    }

    @Test
    @DisplayName("Login con datos válidos devuelve el JWT y /api/auth/me lo reconoce")
    void loginYMe() throws Exception {
        var usuario = crearUsuario("ROLE_CLIENTE");
        String token = login(usuario);
        mockMvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.usuario.email").value(usuario.getEmail()))
                .andExpect(jsonPath("$.rol").value("ROLE_CLIENTE"));
    }

    //*-- 404 --*//

    @Test
    @DisplayName("Una ruta /api inexistente responde 404 JSON (aun sin token), nunca el index.html")
    void rutaApiInexistenteResponde404() throws Exception {
        mockMvc.perform(get("/api/ruta-inexistente"))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    @DisplayName("Un archivo estático inexistente responde 404")
    void archivoInexistenteResponde404() throws Exception {
        mockMvc.perform(get("/noexiste.js"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    //*-- SPA ANGULAR --*//

    @Test
    @DisplayName("La raíz y las rutas de la SPA sin extensión devuelven el index.html de Angular")
    void fallbackDeLaSpa() throws Exception {
        for (String ruta : new String[]{"/", "/productos", "/producto/5", "/auth/login", "/admin/pedidos", "/mis-pedidos/3/detalle"}) {
            mockMvc.perform(get(ruta))
                    .andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML))
                    .andExpect(content().string(containsString("<app-root")));
        }
    }

    @Test
    @DisplayName("Las imágenes de static/img se siguen sirviendo en /img/...")
    void sirveImagenes() throws Exception {
        mockMvc.perform(get("/img/logo.png"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.IMAGE_PNG));
    }

    @Test
    @DisplayName("CORS: ng serve (localhost:4200) puede llamar a la API; otro origen no")
    void corsParaNgServe() throws Exception {
        mockMvc.perform(options("/api/checkout")
                        .header(HttpHeaders.ORIGIN, "http://localhost:4200")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:4200"));
        mockMvc.perform(options("/api/checkout")
                        .header(HttpHeaders.ORIGIN, "http://otro-sitio.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden());
    }
}
