import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { AdminService } from '../../../services/admin.service';
import { ToastService } from '../../../services/toast.service';
import { InventarioItem } from '../../../models/admin.model';
import { PaginationComponent } from '../../../shared/ui';
import { AdminErrores } from '../admin-util';
import { ConfirmarDialogoComponent } from '../confirmar-dialogo';
import { tienePermiso } from '../permisos';

/**
 * Stock por variante (ALMACENERO, VENDEDOR, ADMIN), de menor a mayor.
 * Reabastecer: solo ALMACENERO y ADMIN. La API devuelve la lista completa: se pagina aquí.
 */
@Component({
  selector: 'app-admin-inventario',
  imports: [RouterLink, CurrencyPipe, ReactiveFormsModule, PaginationComponent, ConfirmarDialogoComponent],
  templateUrl: './inventario.html',
  styleUrl: './inventario.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminInventarioComponent {
  private readonly api = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  protected readonly puedeReabastecer = tienePermiso(this.roles, 'inventario.reabastecer');
  protected readonly puedeVerProducto = tienePermiso(this.roles, 'productos.editar');
  protected readonly tamanio = 25;

  protected readonly q = signal('');
  protected readonly umbral = signal(25);
  protected readonly soloCriticos = signal(false);
  protected readonly pagina = signal(0);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly items = signal<InventarioItem[]>([]);

  protected readonly criticas = computed(() => this.items().filter((i) => i.stock <= this.umbral()).length);
  protected readonly hayFiltros = computed(() => !!this.q().trim() || this.soloCriticos());
  protected readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.items().length / this.tamanio)));
  protected readonly visibles = computed(() => {
    const desde = this.pagina() * this.tamanio;
    return this.items().slice(desde, desde + this.tamanio);
  });
  protected readonly rango = computed(() => {
    const desde = this.pagina() * this.tamanio + 1;
    return `${desde}–${desde + this.visibles().length - 1} de ${this.items().length}`;
  });

  protected readonly aReabastecer = signal<InventarioItem | null>(null);
  protected readonly guardando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    cantidad: [10, [Validators.required, Validators.min(1), Validators.max(10000), Validators.pattern(/^\d+$/)]],
    proveedor: ['', Validators.maxLength(80)],
  });

  private readonly busqueda$ = new Subject<string>();
  private peticion?: Subscription;

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    this.q.set(params.get('q') ?? '');
    this.soloCriticos.set(params.get('criticos') === '1');
    const umbral = Number(params.get('umbral'));
    if (params.has('umbral') && umbral >= 0 && umbral <= 10000) this.umbral.set(Math.trunc(umbral));
    this.busqueda$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe((texto) => {
      if (texto.trim() === this.q().trim()) return;
      this.q.set(texto);
      this.actualizarUrlYCargar();
    });
    this.cargar();
  }

  protected buscar(texto: string): void {
    this.busqueda$.next(texto);
  }

  protected cambiarUmbral(valor: string): void {
    const n = Math.trunc(Number(valor));
    this.umbral.set(Number.isFinite(n) && n >= 0 ? Math.min(n, 10000) : 25);
    this.actualizarUrlYCargar();
  }

  protected cambiarCriticos(valor: boolean): void {
    this.soloCriticos.set(valor);
    this.actualizarUrlYCargar();
  }

  private actualizarUrlYCargar(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        q: this.q().trim() || null,
        criticos: this.soloCriticos() ? 1 : null,
        umbral: this.umbral() === 25 ? null : this.umbral(),
      },
    });
    this.cargar();
  }

  protected cargar(): void {
    this.peticion?.unsubscribe();
    this.cargando.set(true);
    this.error.set(null);
    this.peticion = this.api
      .inventario({ umbral: this.umbral(), soloCriticos: this.soloCriticos(), q: this.q() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (items) => {
          this.items.set(items);
          this.pagina.set(0);
          this.cargando.set(false);
        },
        error: (err) => {
          this.error.set(this.errores.manejar(err, 'No se pudo cargar el inventario.', false));
          this.cargando.set(false);
        },
      });
  }

  protected abrir(v: InventarioItem): void {
    this.form.reset({ cantidad: 10, proveedor: '' });
    this.aReabastecer.set(v);
  }

  protected reabastecer(): void {
    const v = this.aReabastecer();
    if (!v) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { cantidad, proveedor } = this.form.getRawValue();
    this.guardando.set(true);
    this.api.reabastecer(v.detalleId, Number(cantidad), proveedor).subscribe({
      next: (actualizado) => {
        this.guardando.set(false);
        this.aReabastecer.set(null);
        this.items.update((lista) =>
          lista.map((i) => (i.detalleId === v.detalleId ? { ...i, stock: actualizado.stock, critico: actualizado.stock <= this.umbral() } : i)),
        );
        this.toast.exito(`Ingresaron ${cantidad} u. de ${v.sku}. Stock actual: ${actualizado.stock}.`);
      },
      error: (err) => {
        this.guardando.set(false);
        this.errores.manejar(err, 'No se pudo registrar el ingreso.');
      },
    });
  }
}
