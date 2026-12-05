import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { ToastService } from '../../services/toast.service';
import { OrderStatus, Pedido, getOrderStatusLabel } from '../../models/payment';
import {
  EmptyStateComponent,
  FechaLmllPipe,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  OrderTimelineComponent,
  SolesPipe,
} from '../../shared/ui';
import { claseEstadoPedido, mensajeError } from '../../shared/utils';

type Filtro = 'todos' | 'curso' | 'entregados' | 'cancelados';

const EN_CURSO: OrderStatus[] = ['PENDIENTE', 'PAGADO', 'ENVIADO'];

/**
 * Mis pedidos (`GET /api/mis-pedidos`): lista con detalle desplegable, línea de tiempo,
 * PIN de entrega, comprobante PDF, "Ya lo recibí" y "Volver a comprar".
 * `?pedido=<id>` abre ese pedido (enlace desde el resultado del pago).
 */
@Component({
  selector: 'app-mis-pedidos',
  imports: [RouterLink, EmptyStateComponent, ImgFallbackDirective, OrderTimelineComponent, SolesPipe, FechaLmllPipe],
  templateUrl: './mis-pedidos.html',
  styleUrl: './mis-pedidos.scss',
})
export class MisPedidosComponent {
  protected readonly auth = inject(AuthService);
  private readonly orders = inject(OrderService);
  private readonly cart = inject(CartService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly claseEstado = claseEstadoPedido;
  protected readonly etiquetaEstado = getOrderStatusLabel;

  protected readonly pedidos = signal<Pedido[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly abiertos = signal<ReadonlySet<number>>(new Set());
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly descargando = signal<number | null>(null);
  protected readonly confirmando = signal<number | null>(null);
  protected readonly enviandoConfirmacion = signal(false);

  protected readonly filtros = computed(() => {
    const lista = this.pedidos();
    return [
      { id: 'todos' as Filtro, texto: 'Todos', total: lista.length },
      { id: 'curso' as Filtro, texto: 'En curso', total: lista.filter((p) => EN_CURSO.includes(p.estado)).length },
      { id: 'entregados' as Filtro, texto: 'Entregados', total: lista.filter((p) => p.estado === 'ENTREGADO').length },
      { id: 'cancelados' as Filtro, texto: 'Cancelados', total: lista.filter((p) => p.estado === 'CANCELADO').length },
    ];
  });

  protected readonly visibles = computed(() => {
    const lista = this.pedidos();
    switch (this.filtro()) {
      case 'curso':
        return lista.filter((p) => EN_CURSO.includes(p.estado));
      case 'entregados':
        return lista.filter((p) => p.estado === 'ENTREGADO');
      case 'cancelados':
        return lista.filter((p) => p.estado === 'CANCELADO');
      default:
        return lista;
    }
  });

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.orders
      .misPedidos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lista) => {
          this.pedidos.set(lista ?? []);
          this.cargando.set(false);
          this.abrirDesdeUrl();
        },
        error: (err) => {
          this.cargando.set(false);
          // Un 401 lo resuelve el interceptor (lleva al login).
          if (err?.status !== 401) this.error.set(mensajeError(err, 'No pudimos cargar tus pedidos. Inténtalo de nuevo.'));
        },
      });
  }

  /** Abre el pedido de `?pedido=<id>` y lo lleva a la vista. */
  private abrirDesdeUrl(): void {
    const id = Number(this.route.snapshot.queryParamMap.get('pedido'));
    if (!id || !this.pedidos().some((p) => p.id === id)) return;
    this.abiertos.set(new Set([id]));
    setTimeout(() => document.getElementById(`pedido-${id}`)?.scrollIntoView({ block: 'start' }), 50);
  }

  protected estaAbierto(id: number): boolean {
    return this.abiertos().has(id);
  }

  protected alternar(id: number): void {
    this.abiertos.update((actual) => {
      const nuevo = new Set(actual);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }

  /** Miniaturas (máx. 4) y cuántas prendas quedan fuera. */
  protected miniaturas(p: Pedido): { imagenes: (string | null)[]; extra: number } {
    const imagenes = p.items.slice(0, 4).map((i) => i.imagen);
    return { imagenes, extra: Math.max(0, p.items.length - 4) };
  }

  protected importeProductos(p: Pedido): number {
    return Math.round(p.items.reduce((acc, i) => acc + Number(i.subtotal ?? 0), 0) * 100) / 100;
  }

  /** Envío menos descuentos (total − productos). */
  protected ajuste(p: Pedido): number {
    return Math.round((Number(p.total) - this.importeProductos(p)) * 100) / 100;
  }

  protected muestraPin(p: Pedido): boolean {
    return !!p.codigoEntrega && (p.estado === 'PAGADO' || p.estado === 'ENVIADO');
  }

  protected descargarPdf(p: Pedido): void {
    const ventaId = p.comprobante?.ventaId;
    if (!ventaId || this.descargando()) return;
    this.descargando.set(p.id);
    this.orders.descargarComprobantePdf(ventaId).subscribe({
      next: ({ blob, nombre }) => {
        this.descargando.set(null);
        this.orders.guardarPdf(blob, nombre);
        this.toast.exito(`Descargaste el comprobante ${p.comprobante?.serieCorrelativo ?? ''}`.trim());
      },
      error: (err) => {
        this.descargando.set(null);
        this.toast.error(mensajeError(err, 'No pudimos descargar el comprobante. Inténtalo de nuevo.'));
      },
    });
  }

  protected confirmarRecepcion(p: Pedido): void {
    if (this.enviandoConfirmacion()) return;
    this.enviandoConfirmacion.set(true);
    this.orders.confirmarRecepcion(p.id).subscribe({
      next: (actualizado) => {
        this.enviandoConfirmacion.set(false);
        this.confirmando.set(null);
        this.pedidos.update((lista) => lista.map((x) => (x.id === actualizado.id ? actualizado : x)));
        this.toast.exito('¡Gracias! Registramos que recibiste tu pedido.');
      },
      error: (err) => {
        this.enviandoConfirmacion.set(false);
        this.toast.error(mensajeError(err, 'No pudimos confirmar la recepción. Inténtalo de nuevo.'));
      },
    });
  }

  protected volverAComprar(p: Pedido): void {
    this.cart.agregarDesdePedido(p.items);
  }

  protected puedeRecomprar(p: Pedido): boolean {
    return p.items.some((i) => i.varianteId != null);
  }
}
