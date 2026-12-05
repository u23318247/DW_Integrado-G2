import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderService } from '../../services/order.service';
import { PaymentService } from '../../services/payment.service';
import { ToastService } from '../../services/toast.service';
import {
  CheckoutResponse,
  Comprobante,
  OrderStatus,
  PagoInfo,
  PasoPedido,
  Pedido,
  getPaymentMethodLabel,
} from '../../models/payment';
import {
  EmptyStateComponent,
  FechaLmllPipe,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  OrderTimelineComponent,
  SolesPipe,
} from '../../shared/ui';
import { mensajeError } from '../../shared/utils';

interface LineaVista {
  nombre: string;
  imagen: string | null;
  talla: string | null;
  color: string | null;
  cantidad: number;
  precio: number;
  subtotal: number;
}

/** Datos de la compra para la vista (desde la respuesta del checkout o desde /api/mis-pedidos/{id}). */
interface CompraVista {
  pedidoId: number;
  codigo: string;
  estado: OrderStatus;
  mensaje: string;
  codigoEntrega: string | null;
  direccion: string | null;
  telefono: string | null;
  comprobante: Comprobante | null;
  pago: PagoInfo | null;
  lineas: LineaVista[];
  pasos: PasoPedido[];
  total: number;
  subtotal: number | null;
  descuento: number | null;
  cupon: string | null;
  costoEnvio: number | null;
  zonaEnvio: string | null;
  opGravada: number | null;
  igv: number | null;
}

const PASOS_PAGADO: PasoPedido[] = [
  { estado: 'PAGADO', titulo: 'Pago confirmado', completado: true, actual: true },
  { estado: 'ENVIADO', titulo: 'En camino', completado: false, actual: false },
  { estado: 'ENTREGADO', titulo: 'Entregado', completado: false, actual: false },
];

/**
 * Resultado de una compra aprobada (`/pago-resultado?pedido=<id>`): código de seguimiento,
 * PIN de entrega, pago, comprobante PDF y resumen. Se puede recargar: si no está en
 * sessionStorage se consulta `GET /api/mis-pedidos/{id}`.
 */
@Component({
  selector: 'app-pago-resultado',
  imports: [RouterLink, EmptyStateComponent, ImgFallbackDirective, OrderTimelineComponent, SolesPipe, FechaLmllPipe],
  templateUrl: './pago-resultado.html',
  styleUrl: './pago-resultado.scss',
})
export class PagoResultadoComponent {
  protected readonly auth = inject(AuthService);
  private readonly orders = inject(OrderService);
  private readonly payment = inject(PaymentService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly etiquetaMetodo = getPaymentMethodLabel;

  protected readonly compra = signal<CompraVista | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly descargando = signal(false);

  constructor() {
    const id = Number(this.route.snapshot.queryParamMap.get('pedido')) || null;
    const ultima = this.payment.leerUltimaCompra();
    if (ultima && (!id || ultima.pedidoId === id)) {
      this.compra.set(desdeCheckout(ultima));
      this.cargando.set(false);
    } else if (id) {
      this.orders.miPedido(id).subscribe({
        next: (p) => {
          this.compra.set(desdePedido(p));
          this.cargando.set(false);
        },
        error: (err) => {
          this.cargando.set(false);
          if (err?.status !== 401) {
            this.error.set(err?.status === 404 ? 'No encontramos ese pedido en tu cuenta.' : mensajeError(err));
          }
        },
      });
    } else {
      this.cargando.set(false);
    }
  }

  protected copiarCodigo(codigo: string): void {
    const ok = () => this.toast.exito(`Copiaste el código ${codigo}`);
    try {
      navigator.clipboard.writeText(codigo).then(ok, () => this.toast.info(`Tu código es ${codigo}`));
    } catch {
      this.toast.info(`Tu código es ${codigo}`);
    }
  }

  protected descargarPdf(): void {
    const c = this.compra()?.comprobante;
    if (!c || this.descargando()) return;
    this.descargando.set(true);
    this.orders.descargarComprobantePdf(c.ventaId).subscribe({
      next: ({ blob, nombre }) => {
        this.descargando.set(false);
        this.orders.guardarPdf(blob, nombre);
      },
      error: (err) => {
        this.descargando.set(false);
        this.toast.error(mensajeError(err, 'No pudimos descargar el comprobante. Inténtalo desde Mis pedidos.'));
      },
    });
  }
}

function desdeCheckout(r: CheckoutResponse): CompraVista {
  const res = r.resumen;
  return {
    pedidoId: r.pedidoId,
    codigo: r.codigoSeguimiento,
    estado: r.estado,
    mensaje: r.mensaje,
    codigoEntrega: r.codigoEntrega,
    direccion: r.direccionEnvio,
    telefono: r.telefonoContacto,
    comprobante: r.comprobante,
    pago: r.pago,
    lineas: (res?.items ?? [])
      .filter((l) => l.disponible)
      .map((l) => ({
        nombre: l.nombre ?? 'Prenda',
        imagen: l.imagenUrl,
        talla: l.talla,
        color: l.color,
        cantidad: l.cantidad,
        precio: Number(l.precioUnitario ?? 0),
        subtotal: Number(l.subtotal ?? 0),
      })),
    pasos: PASOS_PAGADO,
    total: Number(r.pago?.monto ?? res?.total ?? 0),
    subtotal: res?.subtotal ?? null,
    descuento: res?.descuento ?? null,
    cupon: res?.cupon?.valido ? res.cupon.codigo : null,
    costoEnvio: res?.costoEnvio ?? null,
    zonaEnvio: res?.envio ? `${res.envio.zona} · ${res.envio.tiempoEstimado}` : null,
    opGravada: res?.opGravada ?? r.comprobante?.subtotal ?? null,
    igv: res?.igv ?? r.comprobante?.igv ?? null,
  };
}

function desdePedido(p: Pedido): CompraVista {
  return {
    pedidoId: p.id,
    codigo: p.codigoSeguimiento,
    estado: p.estado,
    mensaje: p.estadoDescripcion,
    codigoEntrega: p.codigoEntrega,
    direccion: p.direccionEnvio,
    telefono: p.telefonoContacto,
    comprobante: p.comprobante,
    pago: null,
    lineas: p.items.map((i) => ({
      nombre: i.nombre,
      imagen: i.imagen,
      talla: i.talla,
      color: i.color,
      cantidad: i.cantidad,
      precio: Number(i.precio),
      subtotal: Number(i.subtotal),
    })),
    pasos: p.pasos?.length ? p.pasos : PASOS_PAGADO,
    total: Number(p.total),
    subtotal: null,
    descuento: null,
    cupon: null,
    costoEnvio: null,
    zonaEnvio: null,
    opGravada: p.comprobante?.subtotal ?? null,
    igv: p.comprobante?.igv ?? null,
  };
}
