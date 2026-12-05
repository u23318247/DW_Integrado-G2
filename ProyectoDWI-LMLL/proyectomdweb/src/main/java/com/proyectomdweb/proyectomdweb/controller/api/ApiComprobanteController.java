package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.ComprobanteDTO;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.model.Venta;
import com.proyectomdweb.proyectomdweb.service.ComprobanteService;
import com.proyectomdweb.proyectomdweb.service.EmailService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Comprobantes (boleta/factura). Acceso: dueño del pedido, ADMIN o VENDEDOR.
 * El {ventaId} viene en pedido.comprobante.ventaId de /api/mis-pedidos.
 */
@RestController
@RequestMapping("/api/comprobantes")
@RequiredArgsConstructor
public class ApiComprobanteController {

    private final ComprobanteService comprobanteService;
    private final EmailService emailService;

    @GetMapping("/{ventaId}")
    public ComprobanteDTO obtener(@PathVariable Long ventaId, @AuthenticationPrincipal Usuario usuario) {
        return comprobanteService.obtener(ventaId, usuario);
    }

    /** Descarga el PDF. ?descargar=false lo muestra en el navegador (inline). */
    @GetMapping("/{ventaId}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable Long ventaId,
                                      @RequestParam(defaultValue = "true") boolean descargar,
                                      @AuthenticationPrincipal Usuario usuario) {
        byte[] pdf = comprobanteService.generarPdf(ventaId, usuario);
        Venta venta = comprobanteService.ventaAutorizada(ventaId, usuario);
        ContentDisposition disposicion = (descargar ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(ComprobanteService.nombreArchivo(venta))
                .build();
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposicion.toString())
                .body(pdf);
    }

    /** Reenvía el comprobante por correo (simulado: se registra en el log del servidor). */
    @PostMapping("/{ventaId}/enviar")
    public ResponseEntity<Map<String, String>> enviarPorCorreo(@PathVariable Long ventaId,
                                                               @Valid @RequestBody EnvioCorreoRequest request,
                                                               @AuthenticationPrincipal Usuario usuario) {
        Venta venta = comprobanteService.ventaAutorizada(ventaId, usuario);
        emailService.enviarComprobanteEmail(request.email().trim(), venta, comprobanteService.clienteDe(venta));
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(Map.of("mensaje", "Enviamos el comprobante " + venta.getSerieCorrelativo() + " a " + request.email().trim() + "."));
    }

    public record EnvioCorreoRequest(
            @NotBlank(message = "El correo es obligatorio.")
            @Email(message = "El formato del correo no es válido.")
            String email
    ) {}
}
