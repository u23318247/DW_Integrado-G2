import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DOCUMENT } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { AdminService } from '../../../services/admin.service';
import { PedidoAdmin } from '../../../models/admin.model';
import { ImgFallbackDirective } from '../../../shared/ui';
import { AdminErrores } from '../admin-util';
import { EstadoPedidoBadgeComponent } from '../estado-badge';
import { tienePermiso } from '../permisos';
import { AccionesPedidoComponent } from './acciones-pedido';

const METODO_PAGO: Record<string, string> = {
  TARJETA_CREDITO: 'Tarjeta de crédito',
  TARJETA_DEBITO: 'Tarjeta de débito',
  YAPE: 'Yape / Plin',
};

/** Detalle de un pedido: prendas, cliente, envío, comprobante (PDF) y cambio de estado. */
@Component({
  selector: 'app-admin-pedido-detalle',
  imports: [RouterLink, CurrencyPipe, DatePipe, ImgFallbackDirective, EstadoPedidoBadgeComponent, AccionesPedidoComponent],
  templateUrl: './pedido-detalle.html',
  styleUrl: './pedido-detalle.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPedidoDetalleComponent {
  private readonly api = inject(AdminService);
  private readonly errores = inject(AdminErrores);
  private readonly document = inject(DOCUMENT);
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  protected readonly puedeVerComprobante = tienePermiso(this.roles, 'comprobantes.ver');

  protected readonly pedido = signal<PedidoAdmin | null>(null);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly descargando = signal(false);

  protected readonly sumaPrendas = computed(() => (this.pedido()?.items ?? []).reduce((s, i) => s + (i.subtotal ?? 0), 0));
  /** Envío menos descuento (lo que se cobró además de las prendas). */
  protected readonly ajustes = computed(() => {
    const p = this.pedido();
    return p && p.items.length ? Math.round((p.total - this.sumaPrendas()) * 100) / 100 : null;
  });
  protected readonly metodoPago = computed(() => {
    const m = this.pedido()?.comprobante?.metodoPago ?? '';
    return METODO_PAGO[m] ?? m;
  });

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    if (!this.id) {
      this.error.set('El número de pedido no es válido.');
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.api.pedido(this.id).subscribe({
      next: (p) => {
        this.pedido.set(p);
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(this.errores.manejar(err, 'No se pudo cargar el pedido.', false));
        this.cargando.set(false);
      },
    });
  }

  /** El PDF necesita el token: se descarga como blob y se abre en otra pestaña (o se descarga). */
  protected verComprobante(): void {
    const c = this.pedido()?.comprobante;
    if (!c) return;
    this.descargando.set(true);
    this.api.comprobantePdf(c.ventaId).subscribe({
      next: (blob) => {
        this.descargando.set(false);
        const url = URL.createObjectURL(blob);
        // Sin "noopener": con esa opción window.open devuelve null y no se sabría si se bloqueó.
        const ventana = this.document.defaultView?.open(url, '_blank');
        if (!ventana) {
          const enlace = this.document.createElement('a');
          enlace.href = url;
          enlace.download = `Comprobante_LMLL_${c.serieCorrelativo}.pdf`;
          enlace.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (err) => {
        this.descargando.set(false);
        this.errores.manejar(err, 'No se pudo obtener el comprobante.');
      },
    });
  }
}
