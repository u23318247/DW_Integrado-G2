package com.proyectomdweb.proyectomdweb.service;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Cálculos de montos en soles. Los precios del catálogo YA incluyen IGV (precio al consumidor),
 * así que el IGV se desglosa del total: opGravada = total / 1.18 ; igv = total - opGravada.
 */
public final class Montos {

    public static final BigDecimal FACTOR_IGV = new BigDecimal("1.18");

    private Montos() {
    }

    public static BigDecimal redondear(BigDecimal valor) {
        return (valor == null ? BigDecimal.ZERO : valor).setScale(2, RoundingMode.HALF_UP);
    }

    public static BigDecimal opGravada(BigDecimal total) {
        return redondear(total).divide(FACTOR_IGV, 2, RoundingMode.HALF_UP);
    }

    public static BigDecimal igv(BigDecimal total) {
        return redondear(total).subtract(opGravada(total));
    }
}
