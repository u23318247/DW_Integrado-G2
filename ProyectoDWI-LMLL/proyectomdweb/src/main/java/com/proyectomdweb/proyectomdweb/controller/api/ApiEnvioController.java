package com.proyectomdweb.proyectomdweb.controller.api;

import com.proyectomdweb.proyectomdweb.dtos.EnvioDTO;
import com.proyectomdweb.proyectomdweb.service.EnvioService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@RestController
@RequestMapping("/api/envio")
@RequiredArgsConstructor
public class ApiEnvioController {

    private static final Pattern DISPLAY_NAME_PATTERN = Pattern.compile("\"display_name\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    private final EnvioService envioService;

    /** Costo de envío por distrito. "subtotal" = monto de productos ya con descuento. */
    @GetMapping("/calcular")
    public EnvioDTO calcularTarifa(
            @RequestParam(defaultValue = "Lima") String distrito,
            @RequestParam(defaultValue = "0") BigDecimal subtotal) {
        return envioService.calcular(distrito, subtotal);
    }

    /** Autocompletado de direcciones en Perú (OpenStreetMap Nominatim). Si falla devuelve []. */
    @GetMapping("/buscar-direccion")
    public List<Map<String, Object>> buscarDireccion(@RequestParam String q) {
        if (q == null || q.trim().length() < 3) {
            return List.of();
        }
        List<Map<String, Object>> resultados = new ArrayList<>();
        try {
            String encoded = URLEncoder.encode(q.trim(), StandardCharsets.UTF_8);
            String url = "https://nominatim.openstreetmap.org/search?q=" + encoded
                    + "&countrycodes=pe&format=json&limit=5&addressdetails=1";
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .header("User-Agent", "LMLL-Ecommerce/2.0 (proyecto academico)")
                    .timeout(Duration.ofSeconds(5))
                    .GET()
                    .build();
            HttpResponse<String> resp = HTTP.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() == 200) {
                Matcher m = DISPLAY_NAME_PATTERN.matcher(resp.body());
                while (m.find() && resultados.size() < 5) {
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("direccion", m.group(1).replace("\\\"", "\""));
                    resultados.add(entry);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("Error consultando Nominatim: {}", e.getMessage());
        }
        return resultados;
    }
}
