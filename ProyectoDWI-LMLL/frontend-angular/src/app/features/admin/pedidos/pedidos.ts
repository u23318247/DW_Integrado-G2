import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { EstadoPedido, PedidoAdmin } from '../../../models/admin.model';
import { PaginaDTO, paginaVacia } from '../../../models/pagina.model';
import { PaginationComponent } from '../../../shared/ui';
import { AdminErrores, fechaISO } from '../admin-util';
import { ESTADOS_PEDIDO, ETIQUETA_ESTADO } from '../estado-pedido';
import { EstadoPedidoBadgeComponent } from '../estado-badge';
import { AccionesPedidoComponent } from './acciones-pedido';

const TAMANIO = 20;

/** Pedidos: filtros por estado, fecha y texto (código, cliente, DNI), paginación y acciones rápidas. */
@Component({
  selector: 'app-admin-pedidos',
  imports: [RouterLink, CurrencyPipe, DatePipe, PaginationComponent, EstadoPedidoBadgeComponent, AccionesPedidoComponent],
  templateUrl: './pedidos.html',
  styleUrl: './pedidos.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPedidosComponent {
  private readonly api = inject(AdminService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly estados = ESTADOS_PEDIDO;
  protected readonly etiqueta = ETIQUETA_ESTADO;
  protected readonly hoy = fechaISO();

  protected readonly estado = signal<EstadoPedido | ''>('');
  protected readonly q = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly pagina = signal(0);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly resultado = signal<PaginaDTO<PedidoAdmin>>(paginaVacia(TAMANIO));

  protected readonly etiquetaFiltro = computed(() => {
    const e = this.estado();
    return e ? ETIQUETA_ESTADO[e].toLowerCase() : '';
  });
  protected readonly hayFiltros = computed(() => !!(this.estado() || this.q().trim() || this.desde() || this.hasta()));
  protected readonly rango = computed(() => {
    const r = this.resultado();
    if (!r.totalElementos) return '';
    const inicio = r.pagina * r.tamanio + 1;
    return `${inicio}–${inicio + r.contenido.length - 1} de ${r.totalElementos}`;
  });

  private readonly busqueda$ = new Subject<string>();
  private peticion?: Subscription;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((q) => {
      const estado = (q.get('estado') ?? '').toUpperCase() as EstadoPedido;
      this.estado.set(ESTADOS_PEDIDO.includes(estado) ? estado : '');
      this.q.set(q.get('q') ?? '');
      this.desde.set(q.get('desde') ?? '');
      this.hasta.set(q.get('hasta') ?? '');
      this.pagina.set(Math.max(0, (Number(q.get('pagina')) || 1) - 1));
      this.cargar();
    });
    this.busqueda$
      .pipe(debounceTime(350), takeUntilDestroyed())
      .subscribe((texto) => {
        // Se compara con el filtro actual (y no con lo último tecleado) por si se usó "Limpiar".
        if (texto.trim() !== this.q().trim()) this.aplicar({ q: texto });
      });
  }

  protected buscar(texto: string): void {
    this.busqueda$.next(texto);
  }

  /** Cambia filtros (vuelve a la primera página) reflejándolos en la URL. */
  protected aplicar(cambios: Partial<{ estado: string; q: string; desde: string; hasta: string }>, pagina = 0): void {
    const valores = { estado: this.estado(), q: this.q(), desde: this.desde(), hasta: this.hasta(), ...cambios };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        estado: valores.estado || null,
        q: valores.q.trim() || null,
        desde: valores.desde || null,
        hasta: valores.hasta || null,
        pagina: pagina > 0 ? pagina + 1 : null,
      },
    });
  }

  protected limpiar(): void {
    this.aplicar({ estado: '', q: '', desde: '', hasta: '' });
  }

  protected irAPagina(pagina: number): void {
    this.aplicar({}, pagina);
  }

  protected cargar(): void {
    if (this.desde() && this.hasta() && this.desde() > this.hasta()) {
      this.error.set('La fecha "desde" no puede ser posterior a "hasta".');
      this.cargando.set(false);
      return;
    }
    this.peticion?.unsubscribe();
    this.cargando.set(true);
    this.error.set(null);
    this.peticion = this.api
      .pedidos({ estado: this.estado(), q: this.q(), desde: this.desde(), hasta: this.hasta(), pagina: this.pagina(), tamanio: TAMANIO })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.resultado.set(r);
          this.cargando.set(false);
        },
        error: (err) => {
          this.error.set(this.errores.manejar(err, 'No se pudieron cargar los pedidos.', false));
          this.cargando.set(false);
        },
      });
  }

  /** Tras una acción rápida se reemplaza la fila (queda visible con su nuevo estado hasta recargar). */
  protected reemplazar(actualizado: PedidoAdmin): void {
    this.resultado.update((r) => ({
      ...r,
      contenido: r.contenido.map((p) => (p.id === actualizado.id ? actualizado : p)),
    }));
  }
}
