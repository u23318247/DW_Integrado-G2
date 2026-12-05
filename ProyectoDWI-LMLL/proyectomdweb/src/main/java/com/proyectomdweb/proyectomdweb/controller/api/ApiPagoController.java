package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.service.PasarelaPago;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/**
 * Información pública de la pasarela para la pantalla de pago: modo (SIMULADO), métodos aceptados
 * y tarjetas / códigos de prueba. El cobro en sí ocurre en POST /api/checkout.
 */
@RestController
@RequestMapping("/api/pagos")
@RequiredArgsConstructor
public class ApiPagoController {

    private final PasarelaPago pasarelaPago;

    @GetMapping("/config")
    public Map<String, Object> configuracion() {
        return pasarelaPago.configuracionPublica();
    }
}
