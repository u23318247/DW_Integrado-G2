package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.EnvioDTO;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

/**
 * Tarifa de envío (misma regla para GET /api/envio/calcular y para el checkout):
 *   - Compra (con descuento) >= S/ 299.00            -> gratis
 *   - Callao, Bellavista, La Perla                    -> S/ 15.00 (24 - 48 h)
 *   - Distritos de Lima Metropolitana de la lista     -> S/ 12.00 (24 h)
 *   - Cualquier otro (provincias)                     -> S/ 25.00 (3 - 5 días hábiles)
 */
@Service
public class EnvioService {

    public static final BigDecimal UMBRAL_ENVIO_GRATIS = new BigDecimal("299.00");
    private static final BigDecimal TARIFA_CALLAO = new BigDecimal("15.00");
    private static final BigDecimal TARIFA_LIMA = new BigDecimal("12.00");
    private static final BigDecimal TARIFA_PROVINCIA = new BigDecimal("25.00");

    private static final List<String> CALLAO = List.of("callao", "bellavista", "la perla");
    private static final List<String> LIMA = List.of("lima", "miraflores", "san isidro", "surco", "santiago de surco",
            "san borja", "la molina", "jesus maria", "magdalena", "lince", "barranco", "los olivos", "san miguel",
            "pueblo libre", "surquillo", "la victoria", "brena", "rimac", "san juan de lurigancho",
            "san martin de porres", "comas", "independencia", "chorrillos", "ate", "santa anita", "el agustino",
            "villa el salvador", "san juan de miraflores", "villa maria del triunfo", "puente piedra");

    public EnvioDTO calcular(String distrito, BigDecimal montoCompra) {
        String nombre = (distrito == null || distrito.isBlank()) ? "Lima" : distrito.trim();
        String d = normalizar(nombre);
        BigDecimal monto = montoCompra == null ? BigDecimal.ZERO : montoCompra;

        if (monto.compareTo(UMBRAL_ENVIO_GRATIS) >= 0) {
            return new EnvioDTO(nombre, "Envío gratis por compras desde S/ 299.00", BigDecimal.ZERO.setScale(2),
                    UMBRAL_ENVIO_GRATIS, "24 - 48 horas");
        }
        if (CALLAO.stream().anyMatch(zona -> contienePalabras(d, zona))) {
            return new EnvioDTO(nombre, "Callao", TARIFA_CALLAO, UMBRAL_ENVIO_GRATIS, "24 - 48 horas");
        }
        if (LIMA.stream().anyMatch(zona -> contienePalabras(d, zona))) {
            return new EnvioDTO(nombre, "Lima Metropolitana", TARIFA_LIMA, UMBRAL_ENVIO_GRATIS, "24 horas");
        }
        return new EnvioDTO(nombre, "Provincias (courier nacional)", TARIFA_PROVINCIA, UMBRAL_ENVIO_GRATIS,
                "3 - 5 días hábiles");
    }

    /** "Miraflores, Lima" contiene "miraflores" como palabra completa ("Ate" no coincide con "Chimbote"). */
    private static boolean contienePalabras(String texto, String palabras) {
        return (" " + texto + " ").contains(" " + palabras + " ");
    }

    /** Minúsculas, sin tildes y con cualquier signo convertido en espacio. */
    private static String normalizar(String valor) {
        String sinTildes = Normalizer.normalize(valor, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return sinTildes.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim();
    }
}
