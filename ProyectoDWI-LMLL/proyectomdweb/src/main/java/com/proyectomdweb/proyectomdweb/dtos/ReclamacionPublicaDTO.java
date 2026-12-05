package com.proyectomdweb.proyectomdweb.dtos;

import com.proyectomdweb.proyectomdweb.model.Reclamacion;

import java.time.LocalDateTime;

/**
 * Lo que cualquiera puede ver de una reclamación con su código (sin datos personales).
 * plazoDiasHabiles: plazo legal de respuesta (15 días hábiles).
 */
public record ReclamacionPublicaDTO(
        String codigoReclamo,
        String tipo,
        String estado,
        LocalDateTime fechaRegistro,
        String respuestaProveedor,
        int plazoDiasHabiles
) {
    public static final int PLAZO_LEGAL_DIAS_HABILES = 15;

    public static ReclamacionPublicaDTO de(Reclamacion r) {
        return new ReclamacionPublicaDTO(r.getCodigoReclamo(), r.getTipo(), r.getEstado(), r.getFechaRegistro(),
                r.getRespuestaProveedor(), PLAZO_LEGAL_DIAS_HABILES);
    }
}
