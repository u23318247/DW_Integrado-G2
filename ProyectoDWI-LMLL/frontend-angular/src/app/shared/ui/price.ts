import { ChangeDetectionStrategy, Component, OnInit, booleanAttribute, computed, inject, input } from '@angular/core';
import { MonedaService } from '../../services/moneda.service';

/**
 * Precio formateado en la moneda activa (PEN por defecto; USD si el usuario lo elige).
 *   <app-price [monto]="89.9" />                       → S/ 89.90
 *   <app-price [monto]="precio" [anterior]="149.9" />  → precio tachado
 *   <app-price [monto]="precio" tamano="lg" equivalente />  → muestra "≈ US$ 23.97"
 */
@Component({
  selector: 'app-price',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="lm-price" [class.lm-price--sm]="tamano() === 'sm'" [class.lm-price--lg]="tamano() === 'lg'">
      @if (desde()) {
        <span class="lm-price__alt">Desde</span>
      }
      <span>{{ moneda.formatear(monto()) }}</span>
      @if (anterior(); as precioAnterior) {
        <span class="lm-price__old">
          <span class="lm-visually-hidden">Precio anterior:</span>{{ moneda.formatear(precioAnterior) }}
        </span>
      }
      @if (mostrarEquivalente()) {
        <span class="lm-price__alt">≈ {{ moneda.formatear(monto(), 'USD') }}</span>
      }
    </span>
  `,
})
export class PriceComponent implements OnInit {
  protected readonly moneda = inject(MonedaService);

  /** Monto en PEN. */
  readonly monto = input.required<number>();
  /** Precio anterior en PEN (se muestra tachado). */
  readonly anterior = input<number | null>(null);
  readonly tamano = input<'sm' | 'md' | 'lg'>('md');
  /** Antepone "Desde" (productos con precios distintos por variante). */
  readonly desde = input(false, { transform: booleanAttribute });
  /** Muestra la equivalencia en USD cuando la moneda activa es PEN. */
  readonly equivalente = input(false, { transform: booleanAttribute });

  protected readonly mostrarEquivalente = computed(
    () => this.equivalente() && this.moneda.moneda() === 'PEN',
  );

  ngOnInit(): void {
    // La equivalencia necesita la tasa real del backend.
    if (this.equivalente()) this.moneda.cargarTasa();
  }
}
