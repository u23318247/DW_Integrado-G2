package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.CuponEvaluacionDTO;
import com.proyectomdweb.proyectomdweb.dtos.CuponRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.Cupon;
import com.proyectomdweb.proyectomdweb.repository.CuponRepository;
import com.proyectomdweb.proyectomdweb.service.CuponService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;

/**
 * Cupones. Validar es público; listar es para ADMIN/VENDEDOR y crear solo ADMIN (ver SecurityConfig).
 */
@RestController
@RequestMapping("/api/cupones")
@RequiredArgsConstructor
public class ApiCuponController {

    private final CuponRepository cuponRepository;
    private final CuponService cuponService;

    @GetMapping
    public List<Cupon> listarActivos() {
        return cuponRepository.findByActivoTrue();
    }

    /**
     * Siempre responde 200: "valido" indica si se puede aplicar y "mensaje" el motivo.
     * El checkout vuelve a validar el cupón en el servidor; esto es solo para mostrar el descuento.
     */
    @GetMapping("/validar")
    public CuponEvaluacionDTO validar(@RequestParam String codigo,
                                      @RequestParam(defaultValue = "0") BigDecimal subtotal) {
        return cuponService.evaluar(codigo, subtotal);
    }

    @PostMapping
    public ResponseEntity<Cupon> crear(@Valid @RequestBody CuponRequest request) {
        String codigo = request.codigo().trim().toUpperCase(Locale.ROOT);
        if (cuponRepository.findByCodigoIgnoreCase(codigo).isPresent()) {
            throw ApiException.conflicto("Ya existe el cupón " + codigo + ".");
        }
        Cupon cupon = Cupon.builder()
                .codigo(codigo)
                .porcentajeDescuento(request.porcentajeDescuento())
                .montoMinimo(request.montoMinimo() != null ? request.montoMinimo() : BigDecimal.ZERO)
                .fechaExpiracion(request.fechaExpiracion())
                .usosMaximos(request.usosMaximos())
                .usosActuales(0)
                .activo(true)
                .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(cuponRepository.save(cupon));
    }
}
