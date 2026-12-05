import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AdminService } from '../../../services/admin.service';
import { IngresosDTO } from '../../../models/admin.model';
import { AdminErrores, MESES } from '../admin-util';
import { Agrupacion, Barra, aCsv, barrasDesde, escala } from './ingresos.util';

const UNIDAD: Record<Agrupacion, [string, string]> = { dia: ['día', 'Días'], semana: ['semana', 'Semanas'], mes: ['mes', 'Meses'] };

/** Ingresos por período (solo ADMIN): por día o semana de un mes, o por mes de un año; gráfico, tabla y CSV. */
@Component({
  selector: 'app-admin-ingresos',
  imports: [CurrencyPipe, DecimalPipe],
  templateUrl: './ingresos.html',
  styleUrl: './ingresos.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminIngresosComponent {
  private readonly api = inject(AdminService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);

  private readonly hoy = new Date();
  protected readonly anios = Array.from({ length: 4 }, (_, i) => this.hoy.getFullYear() - i);
  protected readonly meses = MESES;
  protected readonly opciones: { valor: Agrupacion; texto: string }[] = [
    { valor: 'dia', texto: 'Día' },
    { valor: 'semana', texto: 'Semana' },
    { valor: 'mes', texto: 'Mes' },
  ];

  protected readonly agrupacion = signal<Agrupacion>('dia');
  protected readonly anio = signal(this.hoy.getFullYear());
  protected readonly mes = signal(this.hoy.getMonth() + 1);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly datos = signal<IngresosDTO | null>(null);
  /** Barra con el tooltip abierto (hover o foco). */
  protected readonly activa = signal<number | null>(null);

  protected readonly barras = computed(() => {
    const d = this.datos();
    return d ? barrasDesde(d, this.agrupacion()) : [];
  });
  protected readonly escala = computed(() => escala(Math.max(0, ...this.barras().map((b) => b.total))));
  protected readonly total = computed(() => Math.round(this.barras().reduce((s, b) => s + b.total, 0) * 100) / 100);
  protected readonly conVentas = computed(() => this.barras().filter((b) => b.total > 0).length);
  protected readonly promedio = computed(() => (this.barras().length ? this.total() / this.barras().length : 0));
  protected readonly mejor = computed(() =>
    this.barras().reduce<Barra | null>((m, b) => (b.total > 0 && (!m || b.total > m.total) ? b : m), null),
  );
  protected readonly unidad = computed(() => UNIDAD[this.agrupacion()][0]);
  protected readonly unidadPlural = computed(() => UNIDAD[this.agrupacion()][1]);
  protected readonly unidadMayus = computed(() => {
    const u = this.unidad();
    return u[0].toUpperCase() + u.slice(1);
  });
  protected readonly titulo = computed(() => {
    const periodo = this.agrupacion() === 'mes' ? `${this.anio()}` : `${MESES[this.mes() - 1]} ${this.anio()}`;
    return `Por ${this.unidad()} · ${periodo}`;
  });

  private peticion?: Subscription;

  constructor() {
    const q = this.route.snapshot.queryParamMap;
    const agrupacion = q.get('agrupar') as Agrupacion;
    if (agrupacion && agrupacion in UNIDAD) this.agrupacion.set(agrupacion);
    const anio = Number(q.get('anio'));
    if (anio >= 2000 && anio <= 2100) this.anio.set(anio);
    const mes = Number(q.get('mes'));
    if (mes >= 1 && mes <= 12) this.mes.set(mes);
    this.cargar();
  }

  protected cambiar(cambios: Partial<{ agrupacion: Agrupacion; anio: number; mes: number }>): void {
    const antes = this.agrupacion() === 'mes';
    if (cambios.agrupacion) this.agrupacion.set(cambios.agrupacion);
    if (cambios.anio) this.anio.set(cambios.anio);
    if (cambios.mes) this.mes.set(cambios.mes);
    this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        agrupar: this.agrupacion() === 'dia' ? null : this.agrupacion(),
        anio: this.anio() === this.hoy.getFullYear() ? null : this.anio(),
        mes: this.agrupacion() === 'mes' || this.mes() === this.hoy.getMonth() + 1 ? null : this.mes(),
      },
    });
    // Día ↔ semana usan los mismos datos (mismo mes): no hace falta volver a pedirlos.
    const ahora = this.agrupacion() === 'mes';
    if (cambios.anio || cambios.mes || antes !== ahora) this.cargar();
  }

  protected cargar(): void {
    this.peticion?.unsubscribe();
    this.cargando.set(true);
    this.error.set(null);
    this.activa.set(null);
    const mes = this.agrupacion() === 'mes' ? null : this.mes();
    this.peticion = this.api.ingresos(this.anio(), mes).subscribe({
      next: (d) => {
        this.datos.set(d);
        this.cargando.set(false);
      },
      error: (err) => {
        this.error.set(this.errores.manejar(err, 'No se pudieron cargar los ingresos.', false));
        this.cargando.set(false);
      },
    });
  }

  protected exportarCsv(): void {
    const csv = aCsv(this.barras(), this.unidadMayus());
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const enlace = this.document.createElement('a');
    const sufijo = this.agrupacion() === 'mes' ? `${this.anio()}` : `${this.anio()}-${String(this.mes()).padStart(2, '0')}`;
    enlace.href = url;
    enlace.download = `ingresos-por-${this.agrupacion()}-${sufijo}.csv`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}
