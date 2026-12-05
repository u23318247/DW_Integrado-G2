import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminService } from '../../../services/admin.service';
import { ToastService } from '../../../services/toast.service';
import { EstadoReclamacion, Reclamacion } from '../../../models/admin.model';
import { AdminErrores, sumarDiasHabiles } from '../admin-util';
import { ESTADOS_RECLAMACION, ETIQUETA_RECLAMACION } from '../estado-pedido';
import { EstadoReclamacionBadgeComponent } from '../estado-badge';

const PLAZO_DIAS_HABILES = 15;

/** Libro de Reclamaciones (ADMIN, VENDEDOR): listado, detalle y respuesta con cambio de estado. */
@Component({
  selector: 'app-admin-reclamaciones',
  imports: [ReactiveFormsModule, DatePipe, CurrencyPipe, EstadoReclamacionBadgeComponent],
  templateUrl: './reclamaciones.html',
  styleUrl: './reclamaciones.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminReclamacionesComponent {
  private readonly api = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly estados = ESTADOS_RECLAMACION;
  protected readonly etiqueta = ETIQUETA_RECLAMACION;

  protected readonly estado = signal<EstadoReclamacion | ''>('');
  protected readonly texto = signal('');
  protected readonly lista = signal<Reclamacion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly seleccionadaId = signal<number | null>(null);
  protected readonly guardando = signal(false);
  protected readonly errorRespuesta = signal<string | null>(null);

  protected readonly filtradas = computed(() => {
    const q = this.texto().trim().toLowerCase();
    if (!q) return this.lista();
    return this.lista().filter((r) =>
      [r.codigoReclamo, r.nombresApellidos, r.numeroDocumento, r.email].some((v) => v?.toLowerCase().includes(q)),
    );
  });
  protected readonly seleccionada = computed(() => this.lista().find((r) => r.id === this.seleccionadaId()) ?? null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    estado: ['PENDIENTE' as EstadoReclamacion, Validators.required],
    respuesta: ['', Validators.maxLength(3000)],
  });

  private readonly panelDetalle = viewChild<ElementRef<HTMLElement>>('detalle');

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const estado = params.get('estado') as EstadoReclamacion;
    if (ESTADOS_RECLAMACION.includes(estado)) this.estado.set(estado);
    this.seleccionadaId.set(Number(params.get('id')) || null);
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    this.api.reclamaciones(this.estado()).subscribe({
      next: (lista) => {
        this.lista.set(lista);
        this.cargando.set(false);
        const actual = this.seleccionada();
        if (actual) this.llenarFormulario(actual);
      },
      error: (err) => {
        this.error.set(this.errores.manejar(err, 'No se pudieron cargar las reclamaciones.', false));
        this.cargando.set(false);
      },
    });
  }

  protected filtrar(estado: EstadoReclamacion | ''): void {
    this.estado.set(estado);
    this.actualizarUrl();
    this.cargar();
  }

  protected seleccionar(id: number): void {
    this.seleccionadaId.set(id);
    const r = this.seleccionada();
    if (r) this.llenarFormulario(r);
    this.actualizarUrl();
    // El foco pasa al detalle; en móvil (detalle debajo de la lista) además se desplaza hasta él.
    setTimeout(() => {
      const panel = this.panelDetalle()?.nativeElement;
      if (!panel) return;
      panel.focus({ preventScroll: true });
      if (panel.ownerDocument.defaultView?.matchMedia?.('(max-width: 991.98px)').matches) {
        panel.scrollIntoView({ block: 'start' });
      }
    }, 0);
  }

  protected vence(r: Reclamacion): Date {
    return sumarDiasHabiles(new Date(r.fechaRegistro), PLAZO_DIAS_HABILES);
  }

  protected vencida(r: Reclamacion): boolean {
    return r.estado !== 'ATENDIDO' && this.vence(r).getTime() < new Date().setHours(0, 0, 0, 0);
  }

  protected guardar(): void {
    const r = this.seleccionada();
    if (!r) return;
    const { estado, respuesta } = this.form.getRawValue();
    if (estado === 'ATENDIDO' && !respuesta.trim()) {
      this.errorRespuesta.set('Para marcarla como atendida escribe la respuesta que se dio al consumidor.');
      return;
    }
    this.errorRespuesta.set(null);
    this.guardando.set(true);
    this.api.responderReclamacion(r.id, estado, respuesta.trim()).subscribe({
      next: (actualizada) => {
        this.guardando.set(false);
        this.lista.update((lista) => lista.map((x) => (x.id === actualizada.id ? actualizada : x)));
        this.llenarFormulario(actualizada);
        this.toast.exito(`${actualizada.codigoReclamo}: ${ETIQUETA_RECLAMACION[actualizada.estado].toLowerCase()}.`);
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorRespuesta.set(this.errores.manejar(err, 'No se pudo guardar la respuesta.', false));
      },
    });
  }

  private llenarFormulario(r: Reclamacion): void {
    this.errorRespuesta.set(null);
    this.form.reset({ estado: r.estado, respuesta: r.respuestaProveedor ?? '' });
  }

  private actualizarUrl(): void {
    this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: { estado: this.estado() || null, id: this.seleccionadaId() },
    });
  }
}
