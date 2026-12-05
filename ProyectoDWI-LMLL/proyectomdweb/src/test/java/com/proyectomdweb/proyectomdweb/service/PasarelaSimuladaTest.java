package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.CheckoutRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

/** Reglas de la pasarela simulada (las mismas que se explican en docs/API.md). */
class PasarelaSimuladaTest {

    private final PasarelaSimulada pasarela = new PasarelaSimulada();
    private static final BigDecimal MONTO = new BigDecimal("150.00");

    private static CheckoutRequest.Pago tarjeta(String numero, String vencimiento) {
        return new CheckoutRequest.Pago("TARJETA_CREDITO", numero, "ANA PRUEBA", vencimiento, "123", null, null);
    }

    private static CheckoutRequest.Pago billetera(String metodo, String celular, String codigo) {
        return new CheckoutRequest.Pago(metodo, null, null, null, null, celular, codigo);
    }

    @Test
    @DisplayName("Tarjetas de prueba 4111... y 5555... se aprueban con código de operación SIM-")
    void tarjetasAprobadas() {
        var visa = pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("4111 1111 1111 1111", "12/40"));
        assertTrue(visa.aprobado());
        assertTrue(visa.codigoOperacion().startsWith("SIM-"));
        assertEquals("VISA **** 1111", visa.medio());

        var mastercard = pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("5555555555554444", "12/40"));
        assertTrue(mastercard.aprobado());
        assertEquals("MASTERCARD **** 4444", mastercard.medio());
    }

    @Test
    @DisplayName("La tarjeta 4000000000000002 se rechaza por fondos insuficientes")
    void tarjetaRechazada() {
        var resultado = pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("4000000000000002", "12/40"));
        assertFalse(resultado.aprobado());
        assertNull(resultado.codigoOperacion());
        assertTrue(resultado.mensaje().contains("fondos insuficientes"));
    }

    @Test
    @DisplayName("Tarjeta vencida se rechaza; formato inválido responde 400")
    void tarjetaVencidaOInvalida() {
        assertFalse(pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("4111111111111111", "01/20")).aprobado());
        assertThrows(ApiException.class, () -> pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("4111111111111112", "12/40")));
        assertThrows(ApiException.class, () -> pasarela.autorizar(MONTO, "PEN", "REF", tarjeta("4111111111111111", "13/40")));
    }

    @Test
    @DisplayName("Yape/Plin: 123456 aprueba, 000000 rechaza, formato inválido 400")
    void billeteras() {
        assertTrue(pasarela.autorizar(MONTO, "PEN", "REF", billetera("YAPE", "987654321", "123456")).aprobado());
        assertFalse(pasarela.autorizar(MONTO, "PEN", "REF", billetera("PLIN", "987654321", "000000")).aprobado());
        assertThrows(ApiException.class, () -> pasarela.autorizar(MONTO, "PEN", "REF", billetera("YAPE", "887654321", "123456")));
        assertThrows(ApiException.class, () -> pasarela.autorizar(MONTO, "PEN", "REF", billetera("YAPE", "987654321", "12")));
    }

    @Test
    @DisplayName("Algoritmo de Luhn")
    void luhn() {
        assertTrue(PasarelaSimulada.pasaLuhn("4111111111111111"));
        assertTrue(PasarelaSimulada.pasaLuhn("4000000000000002"));
        assertFalse(PasarelaSimulada.pasaLuhn("4111111111111112"));
    }
}
