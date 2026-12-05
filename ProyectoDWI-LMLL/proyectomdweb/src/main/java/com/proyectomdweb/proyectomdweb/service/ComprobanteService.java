package com.proyectomdweb.proyectomdweb.service;

import com.lowagie.text.Chunk;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.proyectomdweb.proyectomdweb.dtos.ComprobanteDTO;
import com.proyectomdweb.proyectomdweb.exception.ApiException;
import com.proyectomdweb.proyectomdweb.model.Pedido;
import com.proyectomdweb.proyectomdweb.model.PedidoItem;
import com.proyectomdweb.proyectomdweb.model.Rol;
import com.proyectomdweb.proyectomdweb.model.TipoComprobante;
import com.proyectomdweb.proyectomdweb.model.Usuario;
import com.proyectomdweb.proyectomdweb.model.Venta;
import com.proyectomdweb.proyectomdweb.repository.UsuarioRepository;
import com.proyectomdweb.proyectomdweb.repository.VentaRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;

/**
 * Comprobantes de pago (boleta/factura): consulta, control de acceso y PDF generado en el servidor
 * con OpenPDF. Reemplaza a la vista Thymeleaf comprobante.html, que generaba el PDF en el navegador.
 *
 * Acceso: el dueño del pedido, ADMIN o VENDEDOR. Cualquier otro usuario recibe 404
 * (no se revela que el comprobante existe).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ComprobanteService {

    public static final String RAZON_SOCIAL = "LA MODA TE LLAMA S.A.C.";
    public static final String RUC_EMPRESA = "20608976541";
    public static final String DIRECCION_EMPRESA = "Av. Central 123, Lima - Perú";
    public static final String CORREO_EMPRESA = "soporte@lamodatellama.pe";

    private static final Set<Rol> ROLES_CON_ACCESO_TOTAL = Set.of(Rol.ROLE_ADMIN, Rol.ROLE_VENDEDOR);
    private static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final Color GRIS = new Color(110, 110, 110);
    private static final Color FONDO = new Color(242, 242, 242);

    private final VentaRepository ventaRepository;
    private final UsuarioRepository usuarioRepository;

    @Transactional(readOnly = true)
    public ComprobanteDTO obtener(Long ventaId, Usuario solicitante) {
        return ComprobanteDTO.de(ventaAutorizada(ventaId, solicitante));
    }

    @Transactional(readOnly = true)
    public Venta ventaAutorizada(Long ventaId, Usuario solicitante) {
        Venta venta = ventaRepository.findById(ventaId)
                .orElseThrow(() -> ApiException.noEncontrado("No existe el comprobante " + ventaId + "."));
        boolean esDueno = venta.getPedido() != null && solicitante.getId().equals(venta.getPedido().getUsuarioId());
        boolean esPersonal = ROLES_CON_ACCESO_TOTAL.contains(Rol.desdeTexto(solicitante.getRol()));
        if (!esDueno && !esPersonal) {
            throw ApiException.noEncontrado("No existe el comprobante " + ventaId + ".");
        }
        return venta;
    }

    @Transactional(readOnly = true)
    public Usuario clienteDe(Venta venta) {
        if (venta.getPedido() == null || venta.getPedido().getUsuarioId() == null) {
            return null;
        }
        return usuarioRepository.findById(venta.getPedido().getUsuarioId()).orElse(null);
    }

    public static String nombreArchivo(Venta venta) {
        return "Comprobante_LMLL_" + venta.getSerieCorrelativo() + ".pdf";
    }

    /** Representación impresa del comprobante en PDF (A4). */
    @Transactional(readOnly = true)
    public byte[] generarPdf(Long ventaId, Usuario solicitante) {
        Venta venta = ventaAutorizada(ventaId, solicitante);
        Usuario cliente = clienteDe(venta);
        try {
            return construirPdf(venta, cliente);
        } catch (DocumentException e) {
            log.error("No se pudo generar el PDF del comprobante {}", ventaId, e);
            throw new IllegalStateException("No se pudo generar el PDF del comprobante.", e);
        }
    }

    private byte[] construirPdf(Venta venta, Usuario cliente) throws DocumentException {
        ByteArrayOutputStream salida = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 48, 48, 48, 48);
        PdfWriter.getInstance(doc, salida);
        doc.addTitle("Comprobante " + venta.getSerieCorrelativo());
        doc.addAuthor(RAZON_SOCIAL);
        doc.open();

        Font marca = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 22);
        Font negrita = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10);
        Font normal = FontFactory.getFont(FontFactory.HELVETICA, 10);
        Font pequena = FontFactory.getFont(FontFactory.HELVETICA, 8, GRIS);
        Font titulo = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13);
        Font serie = FontFactory.getFont(FontFactory.COURIER_BOLD, 13, new Color(180, 0, 0));

        // Cabecera: empresa a la izquierda, recuadro del comprobante a la derecha
        PdfPTable cabecera = new PdfPTable(new float[]{60, 40});
        cabecera.setWidthPercentage(100);
        PdfPCell empresa = celdaSinBorde();
        empresa.addElement(new Paragraph("LMLL", marca));
        empresa.addElement(new Paragraph(RAZON_SOCIAL, negrita));
        empresa.addElement(new Paragraph("RUC: " + RUC_EMPRESA, normal));
        empresa.addElement(new Paragraph(DIRECCION_EMPRESA, normal));
        empresa.addElement(new Paragraph(CORREO_EMPRESA, normal));
        cabecera.addCell(empresa);

        boolean esFactura = venta.getTipoComprobante() == TipoComprobante.FACTURA;
        PdfPCell recuadro = new PdfPCell();
        recuadro.setBorderWidth(1.5f);
        recuadro.setPadding(10);
        recuadro.setHorizontalAlignment(Element.ALIGN_CENTER);
        recuadro.addElement(centrado("R.U.C. " + RUC_EMPRESA, negrita));
        recuadro.addElement(centrado(esFactura ? "FACTURA ELECTRÓNICA" : "BOLETA DE VENTA ELECTRÓNICA", titulo));
        recuadro.addElement(centrado(venta.getSerieCorrelativo(), serie));
        cabecera.addCell(recuadro);
        doc.add(cabecera);
        doc.add(new Paragraph(" "));

        // Datos del cliente y de la venta
        Pedido pedido = venta.getPedido();
        PdfPTable datos = new PdfPTable(new float[]{50, 50});
        datos.setWidthPercentage(100);
        PdfPCell izquierda = celdaSinBorde();
        izquierda.addElement(dato("Cliente: ", cliente != null ? cliente.getNombre() : "Cliente general", negrita, normal));
        izquierda.addElement(dato("DNI: ", cliente != null && cliente.getDni() != null ? cliente.getDni() : "-", negrita, normal));
        izquierda.addElement(dato("Correo: ", cliente != null ? cliente.getEmail() : "-", negrita, normal));
        izquierda.addElement(dato("Teléfono: ", pedido != null ? pedido.getTelefonoContacto() : "-", negrita, normal));
        datos.addCell(izquierda);
        PdfPCell derecha = celdaSinBorde();
        derecha.addElement(dato("Fecha de emisión: ",
                venta.getFechaEmision() != null ? venta.getFechaEmision().format(FECHA) : "-", negrita, normal));
        derecha.addElement(dato("Método de pago: ",
                venta.getMetodoPago() != null ? venta.getMetodoPago().name().replace('_', ' ') : "-", negrita, normal));
        derecha.addElement(dato("Estado del pedido: ",
                pedido != null && pedido.getEstado() != null ? pedido.getEstado().name() : "-", negrita, normal));
        derecha.addElement(dato("Pedido: ",
                pedido != null ? PedidoConsultaService.codigoSeguimiento(pedido) : "-", negrita, normal));
        datos.addCell(derecha);
        doc.add(datos);

        if (pedido != null) {
            PdfPTable entrega = new PdfPTable(new float[]{75, 25});
            entrega.setWidthPercentage(100);
            entrega.setSpacingBefore(10);
            PdfPCell direccion = new PdfPCell();
            direccion.setBackgroundColor(FONDO);
            direccion.setBorderColor(FONDO);
            direccion.setPadding(8);
            direccion.addElement(new Paragraph("Dirección de entrega", negrita));
            direccion.addElement(new Paragraph(pedido.getDireccionEnvio() != null ? pedido.getDireccionEnvio() : "-", normal));
            entrega.addCell(direccion);
            PdfPCell pin = new PdfPCell();
            pin.setBackgroundColor(FONDO);
            pin.setBorderColor(FONDO);
            pin.setPadding(8);
            pin.addElement(centrado("PIN de entrega", negrita));
            pin.addElement(centrado(pedido.getCodigoEntrega() != null ? pedido.getCodigoEntrega() : "-",
                    FontFactory.getFont(FontFactory.COURIER_BOLD, 16)));
            entrega.addCell(pin);
            doc.add(entrega);
        }

        // Detalle e importes (precios con IGV incluido; se desglosa la operación gravada)
        PdfPTable detalle = new PdfPTable(new float[]{64, 12, 24});
        detalle.setWidthPercentage(100);
        detalle.setSpacingBefore(14);
        detalle.addCell(encabezado("Descripción", negrita));
        detalle.addCell(encabezado("Cant.", negrita));
        detalle.addCell(encabezado("Importe", negrita));
        List<PedidoItem> items = pedido != null ? pedido.getItems() : List.of();
        if (items.isEmpty()) {
            // Pedidos antiguos, registrados antes de que existieran las líneas de pedido
            detalle.addCell(celda("Prendas La Moda te Llama - pedido "
                    + (pedido != null ? PedidoConsultaService.codigoSeguimiento(pedido) : venta.getId()),
                    normal, Element.ALIGN_LEFT));
            detalle.addCell(celda("1", normal, Element.ALIGN_CENTER));
            detalle.addCell(celda(soles(venta.getTotal()), normal, Element.ALIGN_RIGHT));
        } else {
            BigDecimal sumaPrendas = BigDecimal.ZERO;
            for (PedidoItem item : items) {
                String descripcion = item.getNombre()
                        + (item.getTalla() != null ? " - talla " + item.getTalla() : "")
                        + (item.getColor() != null ? ", " + item.getColor() : "")
                        + " (" + soles(item.getPrecio()) + " c/u)";
                detalle.addCell(celda(descripcion, normal, Element.ALIGN_LEFT));
                detalle.addCell(celda(String.valueOf(item.getCantidad()), normal, Element.ALIGN_CENTER));
                detalle.addCell(celda(soles(item.getSubtotal()), normal, Element.ALIGN_RIGHT));
                sumaPrendas = sumaPrendas.add(item.getSubtotal() != null ? item.getSubtotal() : BigDecimal.ZERO);
            }
            // Diferencia entre lo cobrado y las prendas = envío menos descuento de cupón
            BigDecimal ajuste = venta.getTotal().subtract(sumaPrendas);
            if (ajuste.signum() != 0) {
                detalle.addCell(celda(ajuste.signum() > 0 ? "Envío (neto de descuentos)" : "Descuento (neto de envío)",
                        normal, Element.ALIGN_LEFT));
                detalle.addCell(celda("1", normal, Element.ALIGN_CENTER));
                detalle.addCell(celda(soles(ajuste), normal, Element.ALIGN_RIGHT));
            }
        }
        detalle.addCell(etiquetaTotal("Op. gravada:", negrita));
        detalle.addCell(celda(soles(venta.getSubtotal()), normal, Element.ALIGN_RIGHT));
        detalle.addCell(etiquetaTotal("I.G.V. (18%):", negrita));
        detalle.addCell(celda(soles(venta.getIgv()), normal, Element.ALIGN_RIGHT));
        detalle.addCell(etiquetaTotal("IMPORTE TOTAL:", negrita));
        detalle.addCell(celda(soles(venta.getTotal()), negrita, Element.ALIGN_RIGHT));
        doc.add(detalle);

        doc.add(new Paragraph(" "));
        doc.add(centrado("Representación impresa del comprobante de pago electrónico.", pequena));
        doc.add(centrado("Documento generado por un proyecto académico (UTP): sin validez tributaria ante SUNAT.", pequena));
        doc.add(centrado("¡Gracias por tu compra en La Moda te Llama!", normal));
        doc.close();
        return salida.toByteArray();
    }

    private static PdfPCell celdaSinBorde() {
        PdfPCell c = new PdfPCell();
        c.setBorder(Rectangle.NO_BORDER);
        c.setPadding(2);
        return c;
    }

    private static Paragraph centrado(String texto, Font fuente) {
        Paragraph p = new Paragraph(texto, fuente);
        p.setAlignment(Element.ALIGN_CENTER);
        return p;
    }

    private static Paragraph dato(String etiqueta, String valor, Font fEtiqueta, Font fValor) {
        Paragraph p = new Paragraph();
        p.add(new Chunk(etiqueta, fEtiqueta));
        p.add(new Chunk(valor != null ? valor : "-", fValor));
        return p;
    }

    private static PdfPCell encabezado(String texto, Font fuente) {
        PdfPCell c = new PdfPCell(new Phrase(texto, fuente));
        c.setBackgroundColor(FONDO);
        c.setPadding(6);
        return c;
    }

    private static PdfPCell celda(String texto, Font fuente, int alineacion) {
        PdfPCell c = new PdfPCell(new Phrase(texto, fuente));
        c.setHorizontalAlignment(alineacion);
        c.setPadding(6);
        return c;
    }

    /** Etiqueta de un total que ocupa las columnas Descripción y Cant. */
    private static PdfPCell etiquetaTotal(String etiqueta, Font fuente) {
        PdfPCell c = new PdfPCell(new Phrase(etiqueta, fuente));
        c.setColspan(2);
        c.setHorizontalAlignment(Element.ALIGN_RIGHT);
        c.setPadding(6);
        return c;
    }

    private static String soles(BigDecimal monto) {
        return "S/ " + (monto == null ? "0.00" : monto.setScale(2, RoundingMode.HALF_UP).toPlainString());
    }
}
