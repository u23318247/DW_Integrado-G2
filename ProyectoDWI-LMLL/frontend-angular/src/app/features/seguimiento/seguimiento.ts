import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderService } from '../../services/order.service';
import { Seguimiento, getOrderStatusLabel } from '../../models/payment';
import { FechaLmllPipe, OrderTimelineComponent } from '../../shared/ui';
import {
  PATRON_CODIGO_SEGUIMIENTO,
  claseEstadoPedido,
  mensajeError,
  normalizarCodigoSeguimiento,
} from '../../shared/utils';

/**
 * Rastrear pedido (público): `GET /api/seguimiento/{codigo}`.
 * Acepta `?codigo=LMLL-XXXXXXXX` (enlace del resultado del pago, Mis pedidos y el correo).
 */
@Component({
  selector: 'app-seguimiento',
  imports: [RouterLink, OrderTimelineComponent, FechaLmllPipe],
  templateUrl: './seguimiento.html',
  styleUrl: './seguimiento.scss',
})
export class SeguimientoComponent {
  protected readonly auth = inject(AuthService);
  private readonly orders = inject(OrderService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly claseEstado = claseEstadoPedido;
  protected readonly etiquetaEstado = getOrderStatusLabel;

  protected readonly codigo = signal('');
  protected readonly errorCampo = signal<string | null>(null);
  protected readonly buscando = signal(false);
  protected readonly resultado = signal<Seguimiento | null>(null);
  protected readonly noEncontrado = signal<string | null>(null);

  constructor() {
    // Cada cambio de ?codigo= (incluido el inicial) dispara la búsqueda.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const codigo = normalizarCodigoSeguimiento(params.get('codigo'));
      if (!codigo) {
        this.resultado.set(null);
        this.noEncontrado.set(null);
        return;
      }
      this.codigo.set(codigo);
      this.consultar(codigo);
    });
  }

  protected alEscribir(evento: Event): void {
    this.codigo.set((evento.target as HTMLInputElement).value.toUpperCase());
    this.errorCampo.set(null);
  }

  protected buscar(evento: Event): void {
    evento.preventDefault();
    const codigo = normalizarCodigoSeguimiento(this.codigo());
    this.codigo.set(codigo);
    if (!codigo) {
      this.errorCampo.set('Ingresa el código de seguimiento de tu pedido.');
      return;
    }
    if (!PATRON_CODIGO_SEGUIMIENTO.test(codigo)) {
      this.errorCampo.set('El código tiene el formato LMLL- seguido de 8 letras o números (ej. LMLL-7K3F9Q2M).');
      return;
    }
    this.errorCampo.set(null);
    const actual = normalizarCodigoSeguimiento(this.route.snapshot.queryParamMap.get('codigo'));
    if (actual === codigo) this.consultar(codigo);
    else this.router.navigate([], { relativeTo: this.route, queryParams: { codigo }, replaceUrl: !!actual });
  }

  private consultar(codigo: string): void {
    this.buscando.set(true);
    this.noEncontrado.set(null);
    this.resultado.set(null);
    this.orders
      .seguimiento(codigo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.buscando.set(false);
          this.resultado.set(r);
        },
        error: (err) => {
          this.buscando.set(false);
          this.noEncontrado.set(
            mensajeError(err, `No encontramos un pedido con el código ${codigo}. Revisa el código de tu comprobante.`),
          );
        },
      });
  }
}
