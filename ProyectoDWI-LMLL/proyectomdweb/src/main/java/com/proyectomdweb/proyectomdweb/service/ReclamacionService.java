package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.ReclamacionRequest;
import com.proyectomdweb.proyectomdweb.dtos.ReclamacionRespuestaRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.Reclamacion;
import com.proyectomdweb.proyectomdweb.repository.ReclamacionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Servicio para gestión del Libro de Reclamaciones Virtual
 * Conforme a la Ley N.° 29571 e INDECOPI
 * Alumna: Antonela Jaimes
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ReclamacionService {

    private final ReclamacionRepository reclamacionRepository;

    @Transactional
    public Reclamacion registrar(ReclamacionRequest req) {
        Reclamacion rec = Reclamacion.builder()
                .tipo(req.tipo())
                .tipoDocumento(req.tipoDocumento())
                .numeroDocumento(req.numeroDocumento().trim())
                .nombresApellidos(req.nombresApellidos().trim())
                .email(req.email().trim())
                .telefono(req.telefono())
                .direccion(req.direccion())
                .tipoBien(req.tipoBien())
                .montoReclamado(req.montoReclamado())
                .descripcionBien(req.descripcionBien().trim())
                .detalleReclamo(req.detalleReclamo().trim())
                .pedidoConsumidor(req.pedidoConsumidor().trim())
                .build();
        return registrarReclamacion(rec);
    }

    @Transactional
    public Reclamacion registrarReclamacion(Reclamacion rec) {
        int anio = LocalDateTime.now().getYear();
        String prefijo = (rec.getTipo() != null && rec.getTipo().equalsIgnoreCase("QUEJA")) ? "QUE" : "REC";
        String patron = prefijo + "-" + anio;

        long conteo = reclamacionRepository.countByCodigoReclamoStartingWith(patron) + 1;
        String codigoGenerado = String.format("%s-%05d", patron, conteo);

        rec.setCodigoReclamo(codigoGenerado);
        rec.setEstado("PENDIENTE");
        if (rec.getFechaRegistro() == null) {
            rec.setFechaRegistro(LocalDateTime.now());
        }

        Reclamacion guardada = reclamacionRepository.save(rec);
        log.info("[LIBRO-RECLAMACIONES] Nuevo registro legal creado: {} ({})", codigoGenerado, rec.getTipo());

        enviarConstanciaEmailAsync(guardada);
        return guardada;
    }

    @Transactional(readOnly = true)
    public Optional<Reclamacion> consultarPorCodigo(String codigo) {
        return reclamacionRepository.findByCodigoReclamo(codigo == null ? "" : codigo.trim().toUpperCase(Locale.ROOT));
    }

    /** Todas las reclamaciones (opcionalmente de un estado), de la más reciente a la más antigua. */
    @Transactional(readOnly = true)
    public List<Reclamacion> listar(String estado) {
        return reclamacionRepository.findAll().stream()
                .filter(r -> estado == null || estado.isBlank() || estado.trim().equalsIgnoreCase(r.getEstado()))
                .sorted(Comparator.comparing(Reclamacion::getFechaRegistro,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    @Transactional
    public Reclamacion responder(Long id, ReclamacionRespuestaRequest req) {
        Reclamacion rec = reclamacionRepository.findById(id)
                .orElseThrow(() -> ApiException.noEncontrado("No existe la reclamación " + id + "."));
        if ("ATENDIDO".equals(req.estado()) && (req.respuestaProveedor() == null || req.respuestaProveedor().isBlank())
                && (rec.getRespuestaProveedor() == null || rec.getRespuestaProveedor().isBlank())) {
            throw ApiException.solicitudInvalida("Para marcarla como ATENDIDO escribe la respuesta al consumidor.");
        }
        rec.setEstado(req.estado());
        if (req.respuestaProveedor() != null && !req.respuestaProveedor().isBlank()) {
            rec.setRespuestaProveedor(req.respuestaProveedor().trim());
        }
        log.info("[LIBRO-RECLAMACIONES] {} pasa a {}", rec.getCodigoReclamo(), rec.getEstado());
        return reclamacionRepository.save(rec);
    }

    public void enviarConstanciaEmailAsync(Reclamacion rec) {
        log.info("======================================================================");
        log.info("[INDECOPI / CONSTANCIA DE RECLAMACIÓN - EMAIL SIMULADO]");
        log.info(">>> Código correlativo: {}", rec.getCodigoReclamo());
        log.info(">>> Destino: {}", rec.getEmail());
        log.info(">>> Tipo: {} sobre {}", rec.getTipo(), rec.getTipoBien());
        log.info(">>> Plazo legal de respuesta: 15 días hábiles conforme al D.S. N.° 011-2011-PCM.");
        log.info("======================================================================");
    }
}
