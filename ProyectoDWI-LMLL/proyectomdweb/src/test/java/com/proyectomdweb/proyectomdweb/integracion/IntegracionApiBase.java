package com.proyectomdweb.proyectomdweb.integracion;

import com.jayway.jsonpath.JsonPath;
import com.proyectomdweb.proyectomdweb.model.Categoria;
import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.repository.CategoriaRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoRepository;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Base de las pruebas de integración: contexto completo (seguridad JWT real, controladores,
 * servicios y JPA) sobre H2 en memoria. Cada prueba crea sus propios usuarios y prendas con
 * nombres únicos, así no depende de los datos sembrados ni de otras pruebas.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"dev", "test", "apitest"})
abstract class IntegracionApiBase {

    protected static final String CLAVE = "clave123";

    @Autowired protected MockMvc mockMvc;
    @Autowired protected UsuarioRepository usuarioRepository;
    @Autowired protected PasswordEncoder passwordEncoder;
    @Autowired protected CategoriaRepository categoriaRepository;
    @Autowired protected ProductoRepository productoRepository;
    @Autowired protected ProductoDetalleRepository detalleRepository;

    protected static String unico() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(Locale.ROOT);
    }

    protected Usuario crearUsuario(String rol) {
        Usuario u = new Usuario();
        u.setNombre("Usuaria Prueba");
        u.setEmail("u" + unico().toLowerCase(Locale.ROOT) + "@test.pe");
        u.setPassword(passwordEncoder.encode(CLAVE));
        u.setRol(rol);
        return usuarioRepository.save(u);
    }

    /** Login real por la API: devuelve el JWT. */
    protected String login(Usuario usuario) throws Exception {
        String json = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + usuario.getEmail() + "\",\"password\":\"" + CLAVE + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(json, "$.token");
    }

    protected String tokenDe(String rol) throws Exception {
        return login(crearUsuario(rol));
    }

    protected static String bearer(String token) {
        return "Bearer " + token;
    }

    /** Crea un producto con una variante (talla M, Negro) y devuelve la variante. */
    protected ProductoDetalle crearVariante(String precioBase, String precioAdicional, int stock) {
        Categoria categoria = categoriaRepository.save(Categoria.builder().nombre("Cat-" + unico()).build());
        Producto producto = Producto.builder()
                .nombre("Polo Prueba " + unico())
                .genero("Unisex")
                .imagenUrl("/img/logo.png")
                .precioBase(new BigDecimal(precioBase))
                .disponibilidad(true)
                .categoria(categoria)
                .build();
        ProductoDetalle variante = ProductoDetalle.builder()
                .nombreCompleto(producto.getNombre() + " M Negro")
                .codigo("T-" + unico())
                .imagenUrl("/img/logo.png")
                .marca("LMLL")
                .talla("M")
                .color("Negro")
                .descripcion("Prenda de prueba")
                .stock(stock)
                .precioBase(new BigDecimal(precioBase))
                .precioAdicional(new BigDecimal(precioAdicional))
                .build();
        producto.agregarVariante(variante);
        productoRepository.save(producto);
        return variante;
    }

    protected int stockActual(Long varianteId) {
        return detalleRepository.findById(varianteId).orElseThrow().getStock();
    }
}
