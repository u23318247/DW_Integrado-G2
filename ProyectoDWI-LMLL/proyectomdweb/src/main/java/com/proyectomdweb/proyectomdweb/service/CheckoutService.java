package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.CheckoutRequest;
import com.proyectomdweb.proyectomdweb.dtos.CheckoutResponse;
import com.proyectomdweb.proyectomdweb.dtos.ComprobanteDTO;
import com.proyectomdweb.proyectomdweb.dtos.CotizacionDTO;
import com.proyectomdweb.proyectomdweb.dtos.CuponEvaluacionDTO;
import com.proyectomdweb.proyectomdweb.dtos.EnvioDTO;
import com.proyectomdweb.proyectomdweb.dtos.ItemCarritoRequest;
import com.proyectomdweb.proyectomdweb.dtos.LineaCotizacionDTO;
import com.proyectomdweb.proyectomdweb.dtos.PagoDTO;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.exception.RecursoNoEncontradoException;
import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.MetodoPago;
import com.proyectomdweb.proyectomdweb.model.Pedido;
import com.proyectomdweb.proyectomdweb.model.PedidoItem;
import com.proyectomdweb.proyectomdweb.model.Producto;
import com.proyectomdweb.proyectomdweb.model.ProductoDetalle;
import com.proyectomdweb.proyectomdweb.model.TipoComprobante;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.model.Venta;
import com.proyectomdweb.proyectomdweb.repository.PedidoRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import com.proyectomdweb.proyectomdweb.repository.VentaRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Carrito -> pedido -> pago -> comprobante.
 *
 * El carrito vive en el navegador; el backend NO confía en sus precios ni totales:
 * con cada varianteId lee de la BD el precio (precioBase + precioAdicional) y el stock.
 *
 * Flujo de POST /api/checkout (una sola transacción):
 *   1. Idempotencia: si la SPA reenvía la misma idempotencyKey se devuelve la compra ya hecha (no cobra dos veces).
 *   2. Cotización en el servidor: precios reales, stock, cupón (CuponService) y envío (EnvioService).
 *   3. Reserva de stock: se descuenta y se hace flush (el @Version de ProductoDetalle detecta compras simultáneas -> 409).
 *   4. Cobro con la pasarela (PasarelaPago; en local PasarelaSimulada). Si rechaza -> 402 y rollback (el stock vuelve).
 *   5. Se registran Pedido (PAGADO, con PIN de entrega, código de seguimiento y sus líneas) y Venta
 *      (boleta B001-xxxxxx o factura F001-xxxxxx),
 *      se suma el uso del cupón y se completan los datos faltantes del perfil del cliente.
 *   6. Tras el commit se envía el comprobante por correo (EmailService, asíncrono).
 *
 * Las prendas compradas se guardan como PedidoItem (tabla pedido_items) con el precio cobrado.
 */
@Slf4j
@Service
public class CheckoutService {

    public static final String MONEDA = "PEN";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ProductoDetalleRepository productoDetalleRepository;
    private final PedidoRepository pedidoRepository;
    private final VentaRepository ventaRepository;
    private final UsuarioRepository usuarioRepository;
    private final CuponService cuponService;
    private final EnvioService envioService;
    private final PasarelaPago pasarelaPago;
    private final IdempotencyService idempotencyService;
    private final EmailService emailService;
    private final TransactionTemplate transactionTemplate;

    public CheckoutService(ProductoDetalleRepository productoDetalleRepository,
                           PedidoRepository pedidoRepository,
                           VentaRepository ventaRepository,
                           UsuarioRepository usuarioRepository,
                           CuponService cuponService,
                           EnvioService envioService,
                           PasarelaPago pasarelaPago,
                           IdempotencyService idempotencyService,
                           EmailService emailService,
                           PlatformTransactionManager transactionManager) {
        this.productoDetalleRepository = productoDetalleRepository;
        this.pedidoRepository = pedidoRepository;
        this.ventaRepository = ventaRepository;
        this.usuarioRepository = usuarioRepository;
        this.cuponService = cuponService;
        this.envioService = envioService;
        this.pasarelaPago = pasarelaPago;
        this.idempotencyService = idempotencyService;
        this.emailService = emailService;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    //*-- COTIZACIÓN (pública, no crea nada) --*//

    @Transactional(readOnly = true)
    public CotizacionDTO cotizar(List<ItemCarritoRequest> items, String cuponCodigo, String distrito) {
        return calcular(items, cuponCodigo, distrito).dto();
    }

    //*-- CONFIRMAR COMPRA --*//

    public CheckoutResponse confirmar(CheckoutRequest request, Long usuarioId) {
        String clave = (request.idempotencyKey() == null || request.idempotencyKey().isBlank())
                ? null : "checkout:" + usuarioId + ":" + request.idempotencyKey().trim();

        if (clave != null) {
            Object previo = idempotencyService.getCachedResponse(clave);
            if (previo instanceof CheckoutResponse respuestaPrevia) {
                log.info("[CHECKOUT] idempotencyKey repetida: se devuelve el pedido {}", respuestaPrevia.pedidoId());
                return respuestaPrevia;
            }
            if (!idempotencyService.reservar(clave)) {
                throw ApiException.conflicto("Esta compra ya se está procesando. Espera unos segundos.");
            }
        }

        try {
            Resultado resultado = transactionTemplate.execute(status -> procesar(request, usuarioId));
            Objects.requireNonNull(resultado);
            if (clave != null) {
                idempotencyService.registerKey(clave, resultado.respuesta());
            }
            emailService.enviarComprobanteEmail(request.cliente().email().trim(), resultado.venta(), resultado.usuario());
            return resultado.respuesta();
        } catch (RuntimeException e) {
            idempotencyService.liberar(clave);
            throw e;
        }
    }

    private Resultado procesar(CheckoutRequest request, Long usuarioId) {
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new RecursoNoEncontradoException("Usuario no encontrado."));
        TipoComprobante tipo = TipoComprobante.valueOf(request.tipoComprobante());
        validarDatosFactura(tipo, request);

        // 1. Cotización oficial con los datos de la BD
        Calculo calculo = calcular(request.items(), request.cuponCodigo(), request.envio().distrito());
        CotizacionDTO cotizacion = calculo.dto();
        List<String> problemasStock = cotizacion.items().stream()
                .filter(l -> !l.disponible()).map(LineaCotizacionDTO::problema).toList();
        if (!problemasStock.isEmpty()) {
            throw ApiException.conflicto("No se puede completar la compra: " + String.join(" ", problemasStock));
        }
        if (cotizacion.cupon() != null && !cotizacion.cupon().valido()) {
            throw ApiException.solicitudInvalida(cotizacion.cupon().mensaje());
        }

        // 2. Reserva de stock (si otro cliente compró lo mismo a la vez, el flush lanza 409)
        for (Map.Entry<ProductoDetalle, Integer> e : calculo.cantidades().entrySet()) {
            ProductoDetalle detalle = e.getKey();
            detalle.setStock(detalle.getStock() - e.getValue());
        }
        productoDetalleRepository.saveAll(calculo.cantidades().keySet());
        productoDetalleRepository.flush();

        // 3. Cobro con la pasarela (si rechaza, la excepción hace rollback y el stock no cambia)
        String referencia = "LMLL-U" + usuarioId + "-" + System.currentTimeMillis();
        PasarelaPago.ResultadoPago pago = pasarelaPago.autorizar(cotizacion.total(), MONEDA, referencia, request.pago());
        if (!pago.aprobado()) {
            throw ApiException.pagoRechazado(pago.mensaje());
        }

        // 4. Pedido + comprobante
        String direccionEnvio = armarDireccion(request.envio());
        completarPerfil(usuario, request.cliente(), direccionEnvio);

        Pedido pedido = new Pedido();
        pedido.setUsuarioId(usuario.getId());
        pedido.setTotal(cotizacion.total());
        pedido.setEstado(EstadoPedido.PAGADO);
        pedido.setCodigoEntrega(String.valueOf(1000 + RANDOM.nextInt(9000)));
        pedido.setDireccionEnvio(direccionEnvio);
        pedido.setTelefonoContacto(request.cliente().telefono().trim());
        // Líneas del pedido: "foto" de cada prenda con el precio cobrado (se guardan en cascada)
        for (LineaCotizacionDTO linea : cotizacion.items()) {
            pedido.agregarItem(PedidoItem.builder()
                    .productoId(linea.productoId())
                    .productoDetalleId(linea.varianteId())
                    .sku(linea.sku())
                    .nombre(recortar(linea.nombre(), 120))
                    .imagen(recortar(linea.imagenUrl(), 255))
                    .talla(linea.talla())
                    .color(linea.color())
                    .cantidad(linea.cantidad())
                    .precio(linea.precioUnitario())
                    .subtotal(linea.subtotal())
                    .build());
        }
        pedido = pedidoRepository.save(pedido);

        Venta venta = new Venta();
        venta.setPedido(pedido);
        venta.setTipoComprobante(tipo);
        // Valor temporal único (la columna es obligatoria y no admite repetidos); se reemplaza abajo
        venta.setSerieCorrelativo("TMP-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        venta.setMetodoPago(metodoPagoDeBD(request.pago().metodo()));
        venta.setFechaEmision(LocalDateTime.now());
        venta.setSubtotal(cotizacion.opGravada());
        venta.setIgv(cotizacion.igv());
        venta.setTotal(cotizacion.total());
        venta = ventaRepository.save(venta);
        // Serie única derivada del ID (evita correlativos repetidos con compras simultáneas)
        venta.setSerieCorrelativo((tipo == TipoComprobante.FACTURA ? "F001-" : "B001-")
                + String.format("%06d", venta.getId()));
        venta = ventaRepository.save(venta);

        if (cotizacion.cupon() != null && cotizacion.cupon().valido()) {
            cuponService.registrarUso(cotizacion.cupon().codigo());
        }

        String codigo = PedidoConsultaService.codigoSeguimiento(pedido);
        log.info("[CHECKOUT] Pedido {} pagado por {} ({} {}) - comprobante {}", codigo, usuario.getEmail(),
                MONEDA, cotizacion.total(), venta.getSerieCorrelativo());

        PagoDTO pagoDTO = new PagoDTO(pago.codigoOperacion(), "APROBADO", request.pago().metodo(), pago.medio(),
                cotizacion.total(), MONEDA, pasarelaPago.modo(), LocalDateTime.now());
        CheckoutResponse respuesta = new CheckoutResponse(
                pedido.getId(),
                codigo,
                pedido.getEstado().name(),
                "¡Pago aprobado! Tu pedido " + codigo + " fue registrado.",
                pagoDTO,
                ComprobanteDTO.de(venta),
                cotizacion,
                pedido.getCodigoEntrega(),
                pedido.getDireccionEnvio(),
                pedido.getTelefonoContacto()
        );
        return new Resultado(respuesta, venta, usuario);
    }

    //*-- CÁLCULO DE LA COTIZACIÓN --*//

    private Calculo calcular(List<ItemCarritoRequest> items, String cuponCodigo, String distrito) {
        // Se agrupan cantidades por variante (la SPA podría enviar la misma variante dos veces)
        Map<Long, Integer> pedidas = items.stream().collect(Collectors.toMap(
                ItemCarritoRequest::varianteId, ItemCarritoRequest::cantidad, Integer::sum, LinkedHashMap::new));

        Map<Long, ProductoDetalle> variantes = productoDetalleRepository.findAllById(pedidas.keySet()).stream()
                .collect(Collectors.toMap(ProductoDetalle::getId, Function.identity()));

        List<LineaCotizacionDTO> lineas = new ArrayList<>();
        List<String> problemas = new ArrayList<>();
        Map<ProductoDetalle, Integer> cantidades = new LinkedHashMap<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        int prendas = 0;

        for (Map.Entry<Long, Integer> pedida : pedidas.entrySet()) {
            Long varianteId = pedida.getKey();
            int cantidad = pedida.getValue();
            ProductoDetalle d = variantes.get(varianteId);
            if (d == null) {
                String problema = "La prenda con varianteId " + varianteId + " ya no existe.";
                problemas.add(problema);
                lineas.add(new LineaCotizacionDTO(varianteId, null, null, null, null, null, null,
                        null, cantidad, null, 0, false, problema));
                continue;
            }
            Producto producto = d.getProducto();
            int stock = d.getStock() != null ? d.getStock() : 0;
            BigDecimal precio = Montos.redondear(Montos.redondear(d.getPrecioBase())
                    .add(Montos.redondear(d.getPrecioAdicional())));
            BigDecimal subtotalLinea = precio.multiply(BigDecimal.valueOf(cantidad));
            String nombre = producto != null ? producto.getNombre() : d.getNombreCompleto();

            String problema = null;
            if (producto == null || !Boolean.TRUE.equals(producto.getDisponibilidad())) {
                problema = nombre + " ya no está disponible.";
            } else if (stock < cantidad) {
                problema = stock == 0
                        ? nombre + " (talla " + d.getTalla() + ", " + d.getColor() + ") está agotado."
                        : nombre + " (talla " + d.getTalla() + ", " + d.getColor() + "): solo quedan " + stock + " unidades.";
            }

            lineas.add(new LineaCotizacionDTO(
                    d.getId(),
                    producto != null ? producto.getId() : null,
                    d.getCodigo(),
                    nombre,
                    d.getTalla(),
                    d.getColor(),
                    d.getImagenUrl(),
                    precio,
                    cantidad,
                    subtotalLinea,
                    stock,
                    problema == null,
                    problema));

            if (problema != null) {
                problemas.add(problema);
            } else {
                subtotal = subtotal.add(subtotalLinea);
                prendas += cantidad;
                cantidades.put(d, cantidad);
            }
        }

        CuponEvaluacionDTO cupon = null;
        BigDecimal descuento = BigDecimal.ZERO.setScale(2);
        if (cuponCodigo != null && !cuponCodigo.isBlank()) {
            cupon = cuponService.evaluar(cuponCodigo, subtotal);
            if (cupon.valido()) {
                descuento = cupon.descuento();
            } else {
                problemas.add(cupon.mensaje());
            }
        }

        BigDecimal conDescuento = subtotal.subtract(descuento).max(BigDecimal.ZERO);
        EnvioDTO envio = envioService.calcular(distrito, conDescuento);
        BigDecimal costoEnvio = prendas > 0 ? envio.costoEnvio() : BigDecimal.ZERO.setScale(2);
        BigDecimal total = Montos.redondear(conDescuento.add(costoEnvio));

        CotizacionDTO dto = new CotizacionDTO(
                problemas.isEmpty() && prendas > 0,
                problemas,
                lineas,
                prendas,
                Montos.redondear(subtotal),
                cupon,
                Montos.redondear(descuento),
                envio,
                Montos.redondear(costoEnvio),
                total,
                Montos.opGravada(total),
                Montos.igv(total),
                MONEDA
        );
        return new Calculo(dto, cantidades);
    }

    //*-- AUXILIARES --*//

    private static void validarDatosFactura(TipoComprobante tipo, CheckoutRequest request) {
        if (tipo != TipoComprobante.FACTURA) {
            return;
        }
        String ruc = request.ruc() == null ? "" : request.ruc().trim();
        if (!ruc.matches("(10|15|17|20)\\d{9}")) {
            throw ApiException.solicitudInvalida("Para FACTURA ingresa un RUC válido de 11 dígitos (empieza con 10 o 20).");
        }
        if (request.razonSocial() == null || request.razonSocial().trim().length() < 3) {
            throw ApiException.solicitudInvalida("Para FACTURA ingresa la razón social.");
        }
    }

    /** El enum de BD no tiene PLIN: se registra como YAPE (billetera móvil). */
    private static MetodoPago metodoPagoDeBD(String metodo) {
        return switch (metodo) {
            case "TARJETA_DEBITO" -> MetodoPago.TARJETA_DEBITO;
            case "YAPE", "PLIN" -> MetodoPago.YAPE;
            default -> MetodoPago.TARJETA_CREDITO;
        };
    }

    private static String armarDireccion(CheckoutRequest.Envio envio) {
        String direccion = Stream.of(envio.direccion(), envio.distrito(), envio.provincia(), envio.departamento())
                .filter(s -> s != null && !s.isBlank())
                .map(String::trim)
                .collect(Collectors.joining(", "));
        if (envio.referencia() != null && !envio.referencia().isBlank()) {
            direccion += " (Ref.: " + envio.referencia().trim() + ")";
        }
        return direccion.length() <= 255 ? direccion : direccion.substring(0, 255);
    }

    /** Guarda DNI, celular y dirección en el perfil solo si estaban vacíos (para prellenar la próxima compra). */
    private void completarPerfil(Usuario usuario, CheckoutRequest.Cliente cliente, String direccion) {
        boolean cambios = false;
        if (usuario.getDni() == null || usuario.getDni().isBlank()) {
            usuario.setDni(cliente.dni().trim());
            cambios = true;
        }
        if (usuario.getTelefono() == null || usuario.getTelefono().isBlank()) {
            usuario.setTelefono(cliente.telefono().trim());
            cambios = true;
        }
        if (usuario.getDireccion() == null || usuario.getDireccion().isBlank()) {
            usuario.setDireccion(direccion);
            cambios = true;
        }
        if (cambios) {
            usuarioRepository.save(usuario);
        }
    }

    private static String recortar(String valor, int max) {
        return (valor == null || valor.length() <= max) ? valor : valor.substring(0, max);
    }

    private record Calculo(CotizacionDTO dto, Map<ProductoDetalle, Integer> cantidades) {}

    private record Resultado(CheckoutResponse respuesta, Venta venta, Usuario usuario) {}
}
