package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.CheckoutRequest;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * PASARELA DE PAGOS SIMULADA (sandbox local). NO se cobra dinero real ni se llama a ningún servicio externo.
 *
 * Funciona como los "modos de prueba" de Stripe, Culqi o Mercado Pago: valida el formato del medio
 * de pago igual que una pasarela real y decide el resultado con reglas fijas y fáciles de demostrar.
 *
 * TARJETA_CREDITO / TARJETA_DEBITO
 *   - Formato: número de 13 a 19 dígitos que pase el algoritmo de Luhn, titular, vencimiento MM/AA y CVV de 3-4 dígitos.
 *     Un formato inválido responde 400 (no llega a "cobrarse").
 *   - Tarjeta vencida                              -> RECHAZADO
 *   - Número terminado en 0002 (4000000000000002)  -> RECHAZADO por fondos insuficientes
 *   - Cualquier otra tarjeta válida (4111111111111111, 5555555555554444...) -> APROBADO
 *
 * YAPE / PLIN
 *   - Formato: celular de 9 dígitos que empieza con 9 y código de aprobación de 6 dígitos.
 *   - Código 000000 -> RECHAZADO (código vencido) ; cualquier otro (p. ej. 123456) -> APROBADO
 *
 * Los datos de la tarjeta no se guardan ni se escriben en logs: solo se devuelve "VISA **** 1111".
 */
@Slf4j
@Service
@ConditionalOnProperty(name = "app.pagos.modo", havingValue = "SIMULADO", matchIfMissing = true)
public class PasarelaSimulada implements PasarelaPago {

    public static final String MODO = "SIMULADO";
    public static final String TARJETA_APROBADA_VISA = "4111111111111111";
    public static final String TARJETA_APROBADA_MASTERCARD = "5555555555554444";
    public static final String TARJETA_RECHAZADA = "4000000000000002";
    public static final String CODIGO_YAPE_APROBADO = "123456";
    public static final String CODIGO_YAPE_RECHAZADO = "000000";

    @Override
    public String modo() {
        return MODO;
    }

    @Override
    public ResultadoPago autorizar(BigDecimal monto, String moneda, String referencia, CheckoutRequest.Pago datos) {
        if (monto == null || monto.compareTo(BigDecimal.ZERO) <= 0) {
            throw ApiException.solicitudInvalida("El monto a cobrar debe ser mayor que cero.");
        }
        String metodo = datos.metodo().toUpperCase(Locale.ROOT);
        ResultadoPago resultado = switch (metodo) {
            case "TARJETA_CREDITO", "TARJETA_DEBITO" -> autorizarTarjeta(datos);
            case "YAPE", "PLIN" -> autorizarBilletera(metodo, datos);
            default -> throw ApiException.solicitudInvalida("Método de pago no soportado: " + metodo + ".");
        };
        log.info("[PASARELA {}] {} {} {} por {} {} -> {}", MODO, referencia, metodo, resultado.medio(),
                moneda, monto, resultado.aprobado() ? "APROBADO " + resultado.codigoOperacion() : "RECHAZADO");
        return resultado;
    }

    private ResultadoPago autorizarTarjeta(CheckoutRequest.Pago datos) {
        String numero = soloDigitos(datos.numeroTarjeta());
        if (numero.length() < 13 || numero.length() > 19 || !pasaLuhn(numero)) {
            throw ApiException.solicitudInvalida("El número de tarjeta no es válido.");
        }
        if (datos.titular() == null || datos.titular().isBlank()) {
            throw ApiException.solicitudInvalida("Ingresa el nombre del titular de la tarjeta.");
        }
        String cvv = datos.cvv() == null ? "" : datos.cvv().trim();
        if (!cvv.matches("\\d{3,4}")) {
            throw ApiException.solicitudInvalida("El CVV debe tener 3 o 4 dígitos.");
        }
        YearMonth vencimiento = leerVencimiento(datos.vencimiento());

        String medio = marca(numero) + " **** " + numero.substring(numero.length() - 4);
        if (vencimiento.isBefore(YearMonth.now())) {
            return rechazo("La tarjeta está vencida.", medio);
        }
        if (numero.endsWith("0002")) {
            return rechazo("Pago rechazado por el banco emisor: fondos insuficientes.", medio);
        }
        return aprobacion(medio);
    }

    private ResultadoPago autorizarBilletera(String metodo, CheckoutRequest.Pago datos) {
        String celular = soloDigitos(datos.celular());
        if (!celular.matches("9\\d{8}")) {
            throw ApiException.solicitudInvalida("El celular de " + nombreBilletera(metodo)
                    + " debe tener 9 dígitos y empezar con 9.");
        }
        String codigo = datos.codigoAprobacion() == null ? "" : datos.codigoAprobacion().trim();
        if (!codigo.matches("\\d{6}")) {
            throw ApiException.solicitudInvalida("El código de aprobación de " + nombreBilletera(metodo)
                    + " tiene 6 dígitos (lo genera la app).");
        }
        String medio = metodo + " ***-***-" + celular.substring(6);
        if (CODIGO_YAPE_RECHAZADO.equals(codigo)) {
            return rechazo("El código de aprobación de " + nombreBilletera(metodo) + " es inválido o venció.", medio);
        }
        return aprobacion(medio);
    }

    @Override
    public Map<String, Object> configuracionPublica() {
        Map<String, Object> config = new LinkedHashMap<>();
        config.put("modo", MODO);
        config.put("moneda", "PEN");
        config.put("mensaje", "Pasarela en modo de prueba: no se realizan cobros reales.");
        config.put("metodos", List.of("TARJETA_CREDITO", "TARJETA_DEBITO", "YAPE", "PLIN"));
        config.put("tarjetasPrueba", List.of(
                Map.of("numero", TARJETA_APROBADA_VISA, "marca", "VISA", "resultado", "APROBADO"),
                Map.of("numero", TARJETA_APROBADA_MASTERCARD, "marca", "MASTERCARD", "resultado", "APROBADO"),
                Map.of("numero", TARJETA_RECHAZADA, "marca", "VISA", "resultado", "RECHAZADO (fondos insuficientes)")
        ));
        config.put("tarjetaIndicaciones", "Cualquier titular, vencimiento futuro (MM/AA) y CVV de 3 dígitos.");
        config.put("billeteraPrueba", Map.of(
                "celular", "987654321",
                "codigoAprobado", CODIGO_YAPE_APROBADO,
                "codigoRechazado", CODIGO_YAPE_RECHAZADO
        ));
        return config;
    }

    private static ResultadoPago aprobacion(String medio) {
        String codigo = "SIM-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase(Locale.ROOT);
        return new ResultadoPago(true, codigo, "Pago aprobado.", medio);
    }

    private static ResultadoPago rechazo(String motivo, String medio) {
        return new ResultadoPago(false, null, motivo, medio);
    }

    private static YearMonth leerVencimiento(String valor) {
        String v = valor == null ? "" : valor.trim();
        if (!v.matches("(0[1-9]|1[0-2])/\\d{2}")) {
            throw ApiException.solicitudInvalida("El vencimiento debe tener el formato MM/AA (ej. 12/29).");
        }
        return YearMonth.of(2000 + Integer.parseInt(v.substring(3)), Integer.parseInt(v.substring(0, 2)));
    }

    /** Algoritmo de Luhn (dígito verificador de las tarjetas). */
    static boolean pasaLuhn(String numero) {
        int suma = 0;
        boolean duplicar = false;
        for (int i = numero.length() - 1; i >= 0; i--) {
            int d = numero.charAt(i) - '0';
            if (duplicar) {
                d *= 2;
                if (d > 9) d -= 9;
            }
            suma += d;
            duplicar = !duplicar;
        }
        return suma % 10 == 0;
    }

    static String marca(String numero) {
        if (numero.startsWith("4")) return "VISA";
        if (numero.matches("^(5[1-5]|2[2-7]).*")) return "MASTERCARD";
        if (numero.matches("^3[47].*")) return "AMEX";
        if (numero.matches("^3(0|6|8).*")) return "DINERS";
        return "TARJETA";
    }

    private static String nombreBilletera(String metodo) {
        return "PLIN".equals(metodo) ? "Plin" : "Yape";
    }

    private static String soloDigitos(String valor) {
        return valor == null ? "" : valor.replaceAll("\\D", "");
    }
}
