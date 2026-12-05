package com.proyectomdweb.proyectomdweb.dtos;

import java.math.BigDecimal;
import java.util.List;

/**
 * Serie de ingresos para gráficos (GET /api/admin/ingresos).
 * Sin "mes": 12 puntos (Ene..Dic) del año. Con "mes": un punto por día del mes ("1".."31").
 */
public record IngresosDTO(
        int anio,
        Integer mes,
        String periodo,
        BigDecimal total,
        List<GraficaDataDTO> puntos
) {}
