package com.proyectomdweb.proyectomdweb.config;

import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.repository.CategoriaRepository;
import com.proyectomdweb.proyectomdweb.repository.CuponRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoRepository;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/*
 * Datos semilla: con una BD vacía la aplicación arranca sola y crea usuarios de cada rol,
 * categorías, productos con imagen, variantes y cupones. Reiniciar no duplica nada.
 * Corre sobre H2 en memoria (perfil "test"), no necesita PostgreSQL.
 */
@SpringBootTest
@ActiveProfiles({"dev", "test"})
class SemillaDatosTest {

    @Autowired private UsuarioRepository         usuarioRepository;
    @Autowired private CategoriaRepository       categoriaRepository;
    @Autowired private ProductoRepository        productoRepository;
    @Autowired private ProductoDetalleRepository detalleRepository;
    @Autowired private CuponRepository           cuponRepository;
    @Autowired private PasswordEncoder           passwordEncoder;

    @Autowired private UsuarioInicializador  usuarioInicializador;
    @Autowired private CatalogoInicializador catalogoInicializador;
    @Autowired private CuponInicializador    cuponInicializador;

    @Test
    @DisplayName("Al arrancar con la BD vacía crea un usuario de prueba por cada rol (clave admin123)")
    void creaUsuariosDePrueba() {
        assertEquals(5, usuarioRepository.count());
        Set<String> roles = usuarioRepository.findAll().stream().map(Usuario::getRol).collect(Collectors.toSet());
        Set<String> esperados = Arrays.stream(Rol.values()).map(Rol::name).collect(Collectors.toSet());
        assertEquals(esperados, roles);

        Usuario admin = usuarioRepository.findByEmail("admin@email.com").orElseThrow();
        assertTrue(passwordEncoder.matches("admin123", admin.getPassword()));
        assertNotNull(admin.getFechaRegistro(), "fecha_registro debe llenarse al insertar");
    }

    @Test
    @DisplayName("Crea 9 categorías, 18 productos, 360 variantes y 3 cupones")
    void creaCatalogoYCupones() {
        assertEquals(9, categoriaRepository.count());
        assertEquals(18, productoRepository.count());
        assertEquals(360, detalleRepository.count());
        assertEquals(3, cuponRepository.count());
        assertTrue(cuponRepository.findByCodigoIgnoreCase("LMLL10").isPresent());
        assertTrue(categoriaRepository.findByNombreIgnoreCase("Joyería y Pines").isPresent(),
                "Los nombres con tilde deben guardarse bien (sin texto corrupto)");
    }

    @Test
    @DisplayName("Cada producto apunta a una imagen que existe en static/img/productos")
    void imagenesDeProductosExisten() {
        for (Producto p : productoRepository.findAll()) {
            assertTrue(p.getImagenUrl().startsWith(CatalogoInicializador.IMG), p.getImagenUrl());
            assertTrue(new ClassPathResource("static" + p.getImagenUrl()).exists(),
                    "Falta el archivo de la imagen " + p.getImagenUrl());
        }
    }

    @Test
    @DisplayName("Ejecutar otra vez los inicializadores (reinicio) no duplica datos")
    void reiniciarNoDuplica() throws Exception {
        usuarioInicializador.run();
        catalogoInicializador.run();
        cuponInicializador.run();

        assertEquals(5, usuarioRepository.count());
        assertEquals(9, categoriaRepository.count());
        assertEquals(18, productoRepository.count());
        assertEquals(360, detalleRepository.count());
        assertEquals(3, cuponRepository.count());
    }
}
