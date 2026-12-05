package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.model.Venta;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.time.format.DateTimeFormatter;

/**
 * Notificación del comprobante al cliente.
 *
 * Modo SIMULADO: el proyecto no incluye un cliente SMTP, así que el correo se "envía" escribiéndolo
 * en el log del servidor (asíncrono, no retrasa el checkout). Para enviarlo de verdad se agregaría
 * spring-boot-starter-mail y un JavaMailSender aquí, sin cambiar a quien llama a este servicio.
 * Antes se reenviaban el correo y el PIN del cliente a httpbin.org: se eliminó (filtraba datos personales).
 */
@Service
@Slf4j
public class EmailService {

    private final String urlPublica;

    public EmailService(@Value("${app.url-publica:http://localhost:8080}") String urlPublica) {
        this.urlPublica = urlPublica;
    }

    @Async
    public void enviarComprobanteEmail(String destinoEmail, Venta venta, Usuario cliente) {
        if (destinoEmail == null || destinoEmail.isBlank()) {
            log.warn("[EMAIL] No se indicó correo para enviar el comprobante {}.", venta.getSerieCorrelativo());
            return;
        }

        String tipoDoc = venta.getTipoComprobante() != null ? venta.getTipoComprobante().name() : "BOLETA";
        String nombreCliente = (cliente != null && cliente.getNombre() != null) ? cliente.getNombre() : "cliente";
        String fecha = venta.getFechaEmision() != null
                ? venta.getFechaEmision().format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")) : "-";
        String codigoPedido = venta.getPedido() != null
                ? PedidoConsultaService.codigoSeguimiento(venta.getPedido()) : "-";

        log.info("======================================================================");
        log.info("[EMAIL SIMULADO] Para: {}", destinoEmail);
        log.info(">>> Asunto: Tu {} electrónica {} - La Moda te Llama", tipoDoc, venta.getSerieCorrelativo());
        log.info(">>> Hola {}: tu pago fue aprobado el {}. Total: S/ {}", nombreCliente, fecha, venta.getTotal());
        log.info(">>> Pedido {} | Sigue tu envío en {}/seguimiento?codigo={}", codigoPedido, urlPublica, codigoPedido);
        log.info(">>> Descarga tu comprobante desde {}/mis-pedidos", urlPublica);
        log.info("======================================================================");
    }
}
