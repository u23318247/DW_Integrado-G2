import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Observable, catchError, forkJoin, of } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { AdminService } from '../../../services/admin.service';
import { DashboardDTO, EstadoPedido, InventarioItem, PedidoAdmin } from '../../../models/admin.model';
import { PaginaDTO } from '../../../models/pagina.model';
import { AdminErrores } from '../admin-util';
import { ESTADOS_PEDIDO, ETIQUETA_ESTADO } from '../estado-pedido';
import { EstadoPedidoBadgeComponent } from '../estado-badge';
import { ETIQUETA_ROL, rolPrincipal, tienePermiso } from '../permisos';

interface Resumen {
  dashboard: DashboardDTO | null;
  ultimos: PaginaDTO<PedidoAdmin> | null;
  porDespachar: PaginaDTO<PedidoAdmin> | null;
  enCamino: PaginaDTO<PedidoAdmin> | null;
  criticos: InventarioItem[] | null;
}

/**
 * Inicio del panel. ADMIN y VENDEDOR ven los indicadores de `/api/admin/dashboard`;
 * ALMACENERO y REPARTIDOR (sin acceso a ese endpoint) ven su cola de trabajo
 * (pedidos por despachar / en camino y, para almacén, el stock crítico).
 */
@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet, EstadoPedidoBadgeComponent],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminDashboardComponent {
  private readonly api = inject(AdminService);
  private readonly errores = inject(AdminErrores);
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  protected readonly puede = (p: Parameters<typeof tienePermiso>[1]) => tienePermiso(this.roles, p);
  protected readonly conIndicadores = this.puede('dashboard.indicadores');
  protected readonly esAlmacen = this.puede('inventario.reabastecer') && !this.conIndicadores;
  protected readonly rol = ETIQUETA_ROL[rolPrincipal(this.roles) ?? 'ROLE_ADMIN'];
  protected readonly hoy = new Date();

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly datos = signal<Resumen | null>(null);

  protected readonly etiquetaEstado = ETIQUETA_ESTADO;
  protected readonly estados = ESTADOS_PEDIDO;

  /** Barras de "pedidos por estado" (ancho relativo al mayor). */
  protected readonly barras = computed(() => {
    const conteo = this.datos()?.dashboard?.pedidosPorEstado ?? {};
    const maximo = Math.max(1, ...this.estados.map((e) => conteo[e] ?? 0));
    return this.estados.map((estado) => ({
      estado,
      cantidad: conteo[estado] ?? 0,
      porcentaje: Math.round(((conteo[estado] ?? 0) / maximo) * 100),
    }));
  });

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    const nada = of(null);
    const seguro = <T>(obs: Observable<T>): Observable<T | null> =>
      obs.pipe(
        catchError((err) => {
          this.error.set(this.errores.manejar(err, 'No se pudieron cargar algunos datos del panel.', false));
          return of(null);
        }),
      );
    const pedidos = (estado?: EstadoPedido) => seguro(this.api.pedidos({ estado, tamanio: 6 }));

    forkJoin({
      dashboard: this.conIndicadores ? seguro(this.api.dashboard()) : nada,
      ultimos: this.conIndicadores ? pedidos() : nada,
      porDespachar: this.conIndicadores ? nada : pedidos('PAGADO'),
      enCamino: this.conIndicadores || this.esAlmacen ? nada : pedidos('ENVIADO'),
      criticos: this.esAlmacen ? seguro(this.api.inventario({ soloCriticos: true })) : nada,
    }).subscribe((datos) => {
      this.datos.set(datos);
      this.cargando.set(false);
    });
  }

}
