import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../../services/auth.service';
import { AdminService } from '../../../services/admin.service';
import { ToastService } from '../../../services/toast.service';
import { PedidoAdmin } from '../../../models/admin.model';
import { AdminErrores, mensajeError } from '../admin-util';
import { ConfirmarDialogoComponent } from '../confirmar-dialogo';
import { AccionPedido, ETIQUETA_ESTADO, accionesPedido } from '../estado-pedido';

/**
 * Botones para cambiar el estado de un pedido según el rol (ver estado-pedido.ts), con
 * confirmación para cancelar/forzar y un diálogo para el PIN de entrega.
 *   <app-acciones-pedido [pedido]="p" modo="lista" (actualizado)="reemplazar($event)" />
 * En modo "lista" solo se muestran las acciones de avance (no cancelar ni forzar).
 */
@Component({
  selector: 'app-acciones-pedido',
  imports: [ReactiveFormsModule, ConfirmarDialogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: inline-flex; flex-wrap: wrap; gap: var(--lm-space-2); justify-content: flex-end; }
    .ap-peligro { --_fg: var(--lm-danger); --_bd: var(--lm-danger); --_bg-hover: var(--lm-danger); --_fg-hover: var(--lm-bg); }
    .ap-pin { margin-top: var(--lm-space-4); }
    .ap-pin input { max-width: 160px; font-size: 1.25rem; letter-spacing: 0.4em; text-align: center; font-variant-numeric: tabular-nums; }
  `,
  template: `
    @for (a of acciones(); track a.etiqueta; let primera = $first) {
      <button type="button" class="lm-btn lm-btn--sm"
              [class.lm-btn--dark]="primera && !esPeligro(a) && modo() === 'detalle'"
              [class.lm-btn--outline]="!(primera && !esPeligro(a) && modo() === 'detalle')"
              [class.ap-peligro]="esPeligro(a)"
              [disabled]="procesando()" (click)="elegir(a)"
              [attr.aria-label]="a.etiqueta + ' — pedido ' + pedido().codigoSeguimiento">
        <i class="bi" [class]="'bi-' + a.icono" aria-hidden="true"></i>
        {{ modo() === 'lista' ? etiquetaCorta(a) : a.etiqueta }}
      </button>
    } @empty {
      @if (modo() === 'detalle') {
        <span class="adm-sub">{{ sinAcciones() }}</span>
      }
    }

    @if (pendiente(); as a) {
      @if (a.tipo === 'pin') {
        <app-confirmar-dialogo
          titulo="Confirmar entrega con PIN"
          [mensaje]="'Pide al cliente el PIN de 4 dígitos de su comprobante del pedido ' + pedido().codigoSeguimiento + '.'"
          textoConfirmar="Confirmar entrega"
          [peligro]="false"
          [procesando]="procesando()"
          (confirmar)="entregar()"
          (cancelar)="cerrar()"
        >
          <form class="ap-pin" (submit)="$event.preventDefault(); entregar()">
            <label class="adm-field">
              <span>PIN de entrega</span>
              <input class="lm-input" [formControl]="pin" inputmode="numeric" autocomplete="one-time-code"
                     maxlength="4" pattern="[0-9]*" placeholder="0000" data-autofocus
                     [attr.aria-invalid]="errorPin() ? true : null" aria-describedby="ap-pin-error" />
            </label>
            @if (errorPin(); as e) { <p class="lm-error mt-2" id="ap-pin-error" role="alert">{{ e }}</p> }
          </form>
        </app-confirmar-dialogo>
      } @else {
        <app-confirmar-dialogo
          [titulo]="a.etiqueta + '?'"
          [mensaje]="a.confirmar ?? ''"
          [textoConfirmar]="a.etiqueta"
          [peligro]="true"
          [procesando]="procesando()"
          (confirmar)="cambiarEstado(a)"
          (cancelar)="cerrar()"
        />
      }
    }
  `,
})
export class AccionesPedidoComponent {
  private readonly api = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly errores = inject(AdminErrores);
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  readonly pedido = input.required<PedidoAdmin>();
  readonly modo = input<'lista' | 'detalle'>('detalle');
  readonly actualizado = output<PedidoAdmin>();

  protected readonly acciones = computed(() => {
    const todas = accionesPedido(this.pedido().estado, this.roles);
    return this.modo() === 'lista' ? todas.filter((a) => !this.esPeligro(a)) : todas;
  });
  protected readonly sinAcciones = computed(() => {
    const estado = this.pedido().estado;
    if (estado === 'ENTREGADO' || estado === 'CANCELADO') return `Pedido ${ETIQUETA_ESTADO[estado].toLowerCase()}: no admite más cambios.`;
    return 'Tu rol puede ver este pedido, pero no cambiar su estado.';
  });

  protected readonly pendiente = signal<AccionPedido | null>(null);
  protected readonly procesando = signal(false);
  protected readonly errorPin = signal<string | null>(null);
  protected readonly pin = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{4}$/)] });

  protected esPeligro(a: AccionPedido): boolean {
    return a.tipo === 'estado' && a.peligro;
  }

  protected etiquetaCorta(a: AccionPedido): string {
    if (a.tipo === 'pin') return 'Entregar';
    return a.destino === 'ENVIADO' ? 'Despachar' : a.destino === 'PAGADO' ? 'Pagado' : a.etiqueta;
  }

  protected elegir(a: AccionPedido): void {
    if (a.tipo === 'pin') {
      this.pin.reset('');
      this.errorPin.set(null);
      this.pendiente.set(a);
    } else if (a.confirmar) {
      this.pendiente.set(a);
    } else {
      this.cambiarEstado(a);
    }
  }

  protected cerrar(): void {
    if (!this.procesando()) this.pendiente.set(null);
  }

  protected cambiarEstado(a: AccionPedido): void {
    if (a.tipo !== 'estado') return;
    const p = this.pedido();
    this.procesando.set(true);
    this.api.cambiarEstadoPedido(p.id, a.destino).subscribe({
      next: (actualizado) => {
        this.procesando.set(false);
        this.pendiente.set(null);
        this.toast.exito(`Pedido ${p.codigoSeguimiento}: ${ETIQUETA_ESTADO[actualizado.estado].toLowerCase()}.`);
        this.actualizado.emit(actualizado);
      },
      error: (err) => {
        this.procesando.set(false);
        this.pendiente.set(null);
        this.errores.manejar(err, 'No se pudo cambiar el estado del pedido.');
      },
    });
  }

  protected entregar(): void {
    if (this.pin.invalid) {
      this.errorPin.set('Ingresa los 4 dígitos del PIN.');
      return;
    }
    const p = this.pedido();
    this.procesando.set(true);
    this.errorPin.set(null);
    this.api.entregarConPin(p.id, this.pin.value).subscribe({
      next: (actualizado) => {
        this.procesando.set(false);
        this.pendiente.set(null);
        this.toast.exito(`Pedido ${p.codigoSeguimiento} entregado.`);
        this.actualizado.emit(actualizado);
      },
      error: (err) => {
        this.procesando.set(false);
        // PIN incorrecto (400): se muestra en el diálogo para reintentar.
        if (err?.status === 400) {
          this.errorPin.set(mensajeError(err, 'El PIN no coincide.'));
        } else {
          this.pendiente.set(null);
          this.errores.manejar(err, 'No se pudo confirmar la entrega.');
        }
      },
    });
  }
}
