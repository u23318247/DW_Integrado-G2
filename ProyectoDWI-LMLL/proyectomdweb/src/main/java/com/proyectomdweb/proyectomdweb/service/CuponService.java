package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.CuponEvaluacionDTO;
import com.proyectomdweb.proyectomdweb.model.Cupon;
import com.proyectomdweb.proyectomdweb.repository.CuponRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Optional;

/**
 * Reglas de cupones de descuento. Las usan GET /api/cupones/validar (para mostrar el descuento)
 * y el checkout (que vuelve a validar el cupón en el servidor antes de cobrar).
 */
@Service
@RequiredArgsConstructor
public class CuponService {

    private final CuponRepository cuponRepository;

    /** Evalúa el cupón sobre el subtotal de productos. Nunca lanza error: devuelve valido=false con el motivo. */
    @Transactional(readOnly = true)
    public CuponEvaluacionDTO evaluar(String codigo, BigDecimal subtotal) {
        String codigoLimpio = codigo == null ? "" : codigo.trim().toUpperCase(Locale.ROOT);
        BigDecimal base = subtotal == null ? BigDecimal.ZERO : subtotal;
        if (codigoLimpio.isEmpty()) {
            return CuponEvaluacionDTO.invalido(codigoLimpio, "Ingresa un código de cupón.");
        }

        Optional<Cupon> opt = cuponRepository.findByCodigoIgnoreCase(codigoLimpio);
        if (opt.isEmpty()) {
            return CuponEvaluacionDTO.invalido(codigoLimpio, "El cupón " + codigoLimpio + " no existe.");
        }
        Cupon c = opt.get();
        if (!Boolean.TRUE.equals(c.getActivo())) {
            return CuponEvaluacionDTO.invalido(codigoLimpio, "El cupón está inactivo.");
        }
        if (c.getFechaExpiracion() != null && c.getFechaExpiracion().isBefore(LocalDate.now())) {
            return CuponEvaluacionDTO.invalido(codigoLimpio, "El cupón venció el " + c.getFechaExpiracion() + ".");
        }
        if (c.getUsosMaximos() != null && c.getUsosActuales() != null && c.getUsosActuales() >= c.getUsosMaximos()) {
            return CuponEvaluacionDTO.invalido(codigoLimpio, "El cupón alcanzó su límite de usos.");
        }
        BigDecimal minimo = c.getMontoMinimo() != null ? c.getMontoMinimo() : BigDecimal.ZERO;
        if (base.compareTo(minimo) < 0) {
            return CuponEvaluacionDTO.invalido(codigoLimpio,
                    "El cupón requiere una compra mínima de S/ " + minimo.setScale(2, RoundingMode.HALF_UP) + ".");
        }

        BigDecimal descuento = base.multiply(c.getPorcentajeDescuento())
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        return new CuponEvaluacionDTO(
                true,
                c.getCodigo(),
                c.getPorcentajeDescuento(),
                descuento,
                base.subtract(descuento).max(BigDecimal.ZERO),
                "Cupón aplicado: " + c.getPorcentajeDescuento().stripTrailingZeros().toPlainString() + "% de descuento."
        );
    }

    /** Suma un uso al cupón (se llama dentro de la transacción del checkout). */
    @Transactional
    public void registrarUso(String codigo) {
        cuponRepository.findByCodigoIgnoreCase(codigo.trim()).ifPresent(c -> {
            c.setUsosActuales((c.getUsosActuales() != null ? c.getUsosActuales() : 0) + 1);
            cuponRepository.save(c);
        });
    }
}
