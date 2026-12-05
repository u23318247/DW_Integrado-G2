package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.CheckoutRequest;
import com.proyectomdweb.proyectomdweb.dtos.CheckoutResponse;
import com.proyectomdweb.proyectomdweb.dtos.CotizacionDTO;
import com.proyectomdweb.proyectomdweb.dtos.CotizacionRequest;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.service.CheckoutService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * Carrito -> compra. El carrito vive en el navegador; aquí se valida y se cobra.
 *  - POST /api/checkout/cotizar (público): resumen oficial (precios de BD, stock, cupón, envío, IGV).
 *  - POST /api/checkout (con sesión): cobra con la pasarela y registra pedido + comprobante.
 */
@RestController
@RequestMapping("/api/checkout")
@RequiredArgsConstructor
public class ApiCheckoutController {

    private final CheckoutService checkoutService;

    @PostMapping("/cotizar")
    public CotizacionDTO cotizar(@Valid @RequestBody CotizacionRequest request) {
        return checkoutService.cotizar(request.items(), request.cuponCodigo(), request.distrito());
    }

    @PostMapping
    public ResponseEntity<CheckoutResponse> confirmar(@Valid @RequestBody CheckoutRequest request,
                                                      @AuthenticationPrincipal Usuario usuario) {
        return ResponseEntity.status(HttpStatus.CREATED).body(checkoutService.confirmar(request, usuario.getId()));
    }
}
