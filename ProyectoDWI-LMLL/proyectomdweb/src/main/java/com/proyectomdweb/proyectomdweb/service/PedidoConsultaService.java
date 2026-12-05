package com.proyectomdweb.proyectomdweb.service;

import com.proyectomdweb.proyectomdweb.dtos.ClienteResumenDTO;
import com.proyectomdweb.proyectomdweb.dtos.ComprobanteDTO;
import com.proyectomdweb.proyectomdweb.dtos.PaginaDTO;
import com.proyectomdweb.proyectomdweb.dtos.PasoPedidoDTO;
import com.proyectomdweb.proyectomdweb.dtos.PedidoItemDTO;
import com.proyectomdweb.proyectomdweb.dtos.PedidoDTO;
import com.proyectomdweb.proyectomdweb.dtos.SeguimientoDTO;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.EstadoPedido;
import com.proyectomdweb.proyectomdweb.model.Pedido;
import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.model.Venta;
import com.proyectomdweb.proyectomdweb.model.PedidoItem;
import com.proyectomdweb.proyectomdweb.repository.PedidoRepository;
import com.proyectomdweb.proyectomdweb.repository.ProductoDetalleRepository;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import com.proyectomdweb.proyectomdweb.repository.VentaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Consultas y cambios de estado de pedidos: "Mis pedidos" del cliente, panel de administración
 * y seguimiento público por código.
 *
 * Ciclo de vida:  PAGADO -> ENVIADO -> ENTREGADO   (PENDIENTE y CANCELADO como estados especiales)
 *   - PENDIENTE -> PAGADO | CANCELADO
 *   - PAGADO    -> ENVIADO | CANCELADO   (al cancelar se devuelve el stock de sus items)
 *   - ENVIADO   -> ENTREGADO
 *   - ENTREGADO y CANCELADO son finales.
 * Quién puede cambiarlo (además de la regla de URL en SecurityConfig):
 *   - ADMIN: cualquier transición válida (incluso forzar ENTREGADO).
 *   - VENDEDOR: cualquier transición válida excepto ENTREGADO (requiere el PIN del cliente).
 *   - REPARTIDOR: solo PAGADO -> ENVIADO; la entrega la confirma con el PIN (entregarConPin).
 *   - CLIENTE: confirma la recepción de su propio pedido ENVIADO.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class PedidoConsultaService {

    private static final Map<EstadoPedido, Set<EstadoPedido>> TRANSICIONES = Map.of(
            EstadoPedido.PENDIENTE, EnumSet.of(EstadoPedido.PAGADO, EstadoPedido.CANCELADO),
            EstadoPedido.PAGADO, EnumSet.of(EstadoPedido.ENVIADO, EstadoPedido.CANCELADO),
            EstadoPedido.ENVIADO, EnumSet.of(EstadoPedido.ENTREGADO),
            EstadoPedido.ENTREGADO, EnumSet.noneOf(EstadoPedido.class),
            EstadoPedido.CANCELADO, EnumSet.noneOf(EstadoPedido.class)
    );

    private final PedidoRepository pedidoRepository;
    private final VentaRepository ventaRepository;
    private final UsuarioRepository usuarioRepository;
    private final ProductoDetalleRepository productoDetalleRepository;

    //*-- CÓDIGO DE SEGUIMIENTO --*//

    /**
     * Código público del pedido (LMLL-XXXXXXXX). Lo genera la entidad al insertarse y es aleatorio:
     * no revela el id ni permite adivinar los pedidos de otras personas.
     */
    public static String codigoSeguimiento(Pedido pedido) {
        return pedido.getCodigoSeguimiento();
    }

    //*-- CLIENTE: MIS PEDIDOS --*//

    @Transactional(readOnly = true)
    public List<PedidoDTO> misPedidos(Long usuarioId) {
        return pedidoRepository.findByUsuarioIdOrderByIdDesc(usuarioId).stream()
                .map(p -> aDto(p, ventaRepository.findByPedidoId(p.getId()).orElse(null), true, null))
                .toList();
    }

    @Transactional(readOnly = true)
    public PedidoDTO miPedido(Long usuarioId, Long pedidoId) {
        Pedido pedido = pedidoDelUsuario(usuarioId, pedidoId);
        return aDto(pedido, ventaRepository.findByPedidoId(pedido.getId()).orElse(null), true, null);
    }

    @Transactional
    public PedidoDTO confirmarRecepcion(Long usuarioId, Long pedidoId) {
        Pedido pedido = pedidoDelUsuario(usuarioId, pedidoId);
        if (pedido.getEstado() != EstadoPedido.ENVIADO) {
            throw ApiException.conflicto("Solo puedes confirmar la recepción de un pedido ENVIADO (estado actual: "
                    + pedido.getEstado() + ").");
        }
        pedido.setEstado(EstadoPedido.ENTREGADO);
        pedidoRepository.save(pedido);
        log.info("[PEDIDOS] El cliente {} confirmó la recepción de {}", usuarioId, codigoSeguimiento(pedido));
        return aDto(pedido, ventaRepository.findByPedidoId(pedido.getId()).orElse(null), true, null);
    }

    //*-- PÚBLICO: SEGUIMIENTO --*//

    @Transactional(readOnly = true)
    public SeguimientoDTO seguimiento(String codigo) {
        String limpio = codigo == null ? "" : codigo.trim().toUpperCase(Locale.ROOT);
        Pedido pedido = pedidoRepository.findByCodigoSeguimiento(limpio)
                .orElseThrow(() -> ApiException.noEncontrado("No encontramos un pedido con el código " + codigo
                        + ". Revisa el código de tu comprobante (ej. LMLL-7K3F9Q2M)."));
        String cliente = usuarioRepository.findById(pedido.getUsuarioId())
                .map(u -> abreviarNombre(u.getNombre())).orElse("Cliente LMLL");
        return new SeguimientoDTO(
                codigoSeguimiento(pedido),
                pedido.getEstado().name(),
                descripcion(pedido.getEstado()),
                mensajeSeguimiento(pedido.getEstado()),
                pedido.getFechaCreacion(),
                cliente,
                pasos(pedido.getEstado())
        );
    }

    //*-- ADMINISTRACIÓN --*//

    /**
     * Pedidos con filtros (todos opcionales): estado, texto (código, nombre, correo o DNI del cliente)
     * y rango de fechas de compra [desde, hasta] (inclusive). Ordenados del más reciente al más antiguo.
     */
    @Transactional(readOnly = true)
    public PaginaDTO<PedidoDTO> listarAdmin(String estado, String texto, LocalDate desde, LocalDate hasta,
                                            int page, int size) {
        EstadoPedido estadoFiltro = parsearEstado(estado);
        if (desde != null && hasta != null && desde.isAfter(hasta)) {
            throw ApiException.solicitudInvalida("'desde' no puede ser posterior a 'hasta'.");
        }
        String filtro = texto == null ? "" : texto.trim().toLowerCase(Locale.ROOT);

        Map<Long, Venta> ventasPorPedido = ventaRepository.findAll().stream()
                .filter(v -> v.getPedido() != null)
                .collect(Collectors.toMap(v -> v.getPedido().getId(), Function.identity(), (a, b) -> a));
        Map<Long, Usuario> usuarios = usuarioRepository.findAll().stream()
                .collect(Collectors.toMap(Usuario::getId, Function.identity()));

        List<PedidoDTO> resultado = new ArrayList<>();
        for (Pedido p : pedidoRepository.findAllByOrderByIdDesc()) {
            if (estadoFiltro != null && p.getEstado() != estadoFiltro) continue;
            Venta venta = ventasPorPedido.get(p.getId());
            LocalDateTime fecha = fechaDe(p, venta);
            if (desde != null && (fecha == null || fecha.toLocalDate().isBefore(desde))) continue;
            if (hasta != null && (fecha == null || fecha.toLocalDate().isAfter(hasta))) continue;
            Usuario cliente = usuarios.get(p.getUsuarioId());
            if (!filtro.isEmpty() && !coincideTexto(p, cliente, filtro)) continue;
            resultado.add(aDto(p, venta, false, cliente));
        }
        return PaginaDTO.de(resultado, page, size);
    }

    @Transactional(readOnly = true)
    public PedidoDTO detalleAdmin(Long pedidoId) {
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> ApiException.noEncontrado("No existe el pedido " + pedidoId + "."));
        Usuario cliente = usuarioRepository.findById(pedido.getUsuarioId()).orElse(null);
        return aDto(pedido, ventaRepository.findByPedidoId(pedidoId).orElse(null), false, cliente);
    }

    @Transactional
    public PedidoDTO cambiarEstado(Long pedidoId, String nuevoEstadoTexto, Usuario actor) {
        EstadoPedido nuevo = parsearEstado(nuevoEstadoTexto);
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> ApiException.noEncontrado("No existe el pedido " + pedidoId + "."));
        EstadoPedido actual = pedido.getEstado() != null ? pedido.getEstado() : EstadoPedido.PENDIENTE;

        Rol rol = Rol.desdeTexto(actor.getRol());
        if (rol == Rol.ROLE_REPARTIDOR && nuevo != EstadoPedido.ENVIADO) {
            throw ApiException.prohibido("El repartidor solo puede marcar pedidos como ENVIADO; "
                    + "la entrega se confirma con el PIN del cliente.");
        }
        if (rol == Rol.ROLE_VENDEDOR && nuevo == EstadoPedido.ENTREGADO) {
            throw ApiException.prohibido("Para marcar ENTREGADO usa la confirmación con el PIN del cliente.");
        }
        if (actual == nuevo) {
            throw ApiException.conflicto("El pedido ya está en estado " + actual + ".");
        }
        if (!TRANSICIONES.get(actual).contains(nuevo)) {
            throw ApiException.conflicto("No se puede pasar un pedido de " + actual + " a " + nuevo + ".");
        }

        if (nuevo == EstadoPedido.CANCELADO) {
            reponerStock(pedido);
        }
        pedido.setEstado(nuevo);
        pedidoRepository.save(pedido);
        log.info("[PEDIDOS] {} cambió {} de {} a {}", actor.getEmail(), codigoSeguimiento(pedido), actual, nuevo);
        return detalleAdmin(pedidoId);
    }

    @Transactional
    public PedidoDTO entregarConPin(Long pedidoId, String pin, Usuario actor) {
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> ApiException.noEncontrado("No existe el pedido " + pedidoId + "."));
        if (pedido.getEstado() != EstadoPedido.ENVIADO) {
            throw ApiException.conflicto("Solo se puede entregar un pedido ENVIADO (estado actual: "
                    + pedido.getEstado() + ").");
        }
        if (pedido.getCodigoEntrega() == null || !pedido.getCodigoEntrega().trim().equals(pin.trim())) {
            throw ApiException.solicitudInvalida("PIN incorrecto para el pedido " + codigoSeguimiento(pedido)
                    + ". Verifícalo con el cliente.");
        }
        pedido.setEstado(EstadoPedido.ENTREGADO);
        pedidoRepository.save(pedido);
        log.info("[PEDIDOS] {} entregó {} con PIN verificado", actor.getEmail(), codigoSeguimiento(pedido));
        return detalleAdmin(pedidoId);
    }

    //*-- CONVERSIÓN A DTO --*//

    private PedidoDTO aDto(Pedido p, Venta venta, boolean vistaCliente, Usuario cliente) {
        EstadoPedido estado = p.getEstado() != null ? p.getEstado() : EstadoPedido.PENDIENTE;
        ClienteResumenDTO clienteDto = (vistaCliente || cliente == null) ? null : new ClienteResumenDTO(
                cliente.getId(), cliente.getNombre(), cliente.getEmail(), cliente.getTelefono(), cliente.getDni());
        List<PedidoItemDTO> items = p.getItems().stream().map(PedidoItemDTO::de).toList();
        return new PedidoDTO(
                p.getId(),
                codigoSeguimiento(p),
                estado.name(),
                descripcion(estado),
                p.getTotal(),
                fechaDe(p, venta),
                items,
                items.stream().mapToInt(i -> i.cantidad() != null ? i.cantidad() : 0).sum(),
                p.getDireccionEnvio(),
                p.getTelefonoContacto(),
                vistaCliente ? p.getCodigoEntrega() : null,
                venta != null ? ComprobanteDTO.de(venta) : null,
                clienteDto,
                pasos(estado),
                vistaCliente && estado == EstadoPedido.ENVIADO
        );
    }

    /** Devuelve al inventario las prendas de un pedido cancelado (si la variante todavía existe). */
    private void reponerStock(Pedido pedido) {
        for (PedidoItem item : pedido.getItems()) {
            if (item.getProductoDetalleId() == null || item.getCantidad() == null) {
                continue;
            }
            productoDetalleRepository.findById(item.getProductoDetalleId()).ifPresent(detalle -> {
                int actual = detalle.getStock() != null ? detalle.getStock() : 0;
                detalle.setStock(actual + item.getCantidad());
                productoDetalleRepository.save(detalle);
            });
        }
        log.info("[PEDIDOS] Stock repuesto por la cancelación de {}", codigoSeguimiento(pedido));
    }

    private static LocalDateTime fechaDe(Pedido p, Venta venta) {
        if (p.getFechaCreacion() != null) {
            return p.getFechaCreacion();
        }
        return venta != null ? venta.getFechaEmision() : null;
    }

    public static String descripcion(EstadoPedido estado) {
        return switch (estado) {
            case PENDIENTE -> "Pendiente de pago";
            case PAGADO -> "Pago confirmado, preparando tu pedido";
            case ENVIADO -> "En camino";
            case ENTREGADO -> "Entregado";
            case CANCELADO -> "Cancelado";
        };
    }

    private static String mensajeSeguimiento(EstadoPedido estado) {
        return switch (estado) {
            case PENDIENTE -> "Estamos esperando la confirmación del pago.";
            case PAGADO -> "Estamos alistando tus prendas. Sale a reparto en 24 a 48 horas.";
            case ENVIADO -> "Tu pedido está en ruta. Ten a la mano tu PIN de entrega.";
            case ENTREGADO -> "Tu pedido fue entregado. ¡Gracias por comprar en La Moda te Llama!";
            case CANCELADO -> "Este pedido fue cancelado. Escríbenos si tienes dudas.";
        };
    }

    /** Línea de tiempo: Pagado -> En camino -> Entregado (o Cancelado). */
    static List<PasoPedidoDTO> pasos(EstadoPedido estado) {
        if (estado == EstadoPedido.CANCELADO) {
            return List.of(new PasoPedidoDTO("CANCELADO", "Pedido cancelado", true, true));
        }
        List<EstadoPedido> orden = List.of(EstadoPedido.PAGADO, EstadoPedido.ENVIADO, EstadoPedido.ENTREGADO);
        Map<EstadoPedido, String> titulos = Map.of(
                EstadoPedido.PAGADO, "Pago confirmado",
                EstadoPedido.ENVIADO, "En camino",
                EstadoPedido.ENTREGADO, "Entregado");
        int actual = orden.indexOf(estado); // -1 si está PENDIENTE
        List<PasoPedidoDTO> pasos = new ArrayList<>();
        for (int i = 0; i < orden.size(); i++) {
            pasos.add(new PasoPedidoDTO(orden.get(i).name(), titulos.get(orden.get(i)), i <= actual, i == actual));
        }
        return pasos;
    }

    //*-- AUXILIARES --*//

    private Pedido pedidoDelUsuario(Long usuarioId, Long pedidoId) {
        Pedido pedido = pedidoRepository.findById(pedidoId)
                .orElseThrow(() -> ApiException.noEncontrado("No existe el pedido " + pedidoId + "."));
        if (!pedido.getUsuarioId().equals(usuarioId)) {
            // Mismo mensaje que "no existe": no se revela que el pedido es de otra persona
            throw ApiException.noEncontrado("No existe el pedido " + pedidoId + ".");
        }
        return pedido;
    }

    private static EstadoPedido parsearEstado(String estado) {
        if (estado == null || estado.isBlank()) {
            return null;
        }
        try {
            return EstadoPedido.valueOf(estado.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw ApiException.solicitudInvalida("Estado no válido: " + estado
                    + ". Usa PENDIENTE, PAGADO, ENVIADO, ENTREGADO o CANCELADO.");
        }
    }

    private static boolean coincideTexto(Pedido p, Usuario cliente, String filtro) {
        String codigo = codigoSeguimiento(p);
        if ((codigo != null && codigo.toLowerCase(Locale.ROOT).contains(filtro))
                || String.valueOf(p.getId()).equals(filtro)) {
            return true;
        }
        return cliente != null && (
                (cliente.getNombre() != null && cliente.getNombre().toLowerCase(Locale.ROOT).contains(filtro))
                || (cliente.getEmail() != null && cliente.getEmail().toLowerCase(Locale.ROOT).contains(filtro))
                || (cliente.getDni() != null && cliente.getDni().contains(filtro)));
    }

    /** "Antonela Jaimes Daza" -> "Antonela J." (el seguimiento es público). */
    static String abreviarNombre(String nombre) {
        if (nombre == null || nombre.isBlank()) {
            return "Cliente LMLL";
        }
        String[] partes = nombre.trim().split("\\s+");
        return partes.length == 1 ? partes[0] : partes[0] + " " + partes[1].charAt(0) + ".";
    }
}
