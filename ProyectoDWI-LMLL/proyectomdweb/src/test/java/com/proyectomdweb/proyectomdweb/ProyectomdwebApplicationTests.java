package com.proyectomdweb.proyectomdweb;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

// "test" reemplaza la BD de "dev" por H2 en memoria (src/test/resources/application-test.properties)
@SpringBootTest
@ActiveProfiles({"dev", "test"})
class ProyectomdwebApplicationTests {

	@Test
	void contextLoads() {
	}

}
