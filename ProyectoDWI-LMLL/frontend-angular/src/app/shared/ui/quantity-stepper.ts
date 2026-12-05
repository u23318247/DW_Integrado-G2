import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

/**
 * Selector de cantidad con botones − / +.
 *   <app-quantity-stepper [(valor)]="cantidad" [max]="stock" />
 *   <app-quantity-stepper [valor]="item.cantidad" (valorChange)="cart.actualizarCantidad(clave, $event)" />
 */
@Component({
  selector: 'app-quantity-stepper',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lm-qty" [class.lm-qty--sm]="tamano() === 'sm'" role="group" [attr.aria-label]="etiqueta()">
      <button type="button" class="lm-qty__btn" [disabled]="valor() <= min()" (click)="cambiar(-1)"
              [attr.aria-label]="'Disminuir ' + etiqueta().toLowerCase()">
        <i class="bi bi-dash" aria-hidden="true"></i>
      </button>
      <span class="lm-qty__value" aria-live="polite">{{ valor() }}</span>
      <button type="button" class="lm-qty__btn" [disabled]="valor() >= max()" (click)="cambiar(1)"
              [attr.aria-label]="'Aumentar ' + etiqueta().toLowerCase()">
        <i class="bi bi-plus" aria-hidden="true"></i>
      </button>
    </div>
  `,
})
export class QuantityStepperComponent {
  readonly valor = model(1);
  readonly min = input(1);
  readonly max = input(99);
  readonly tamano = input<'sm' | 'md'>('md');
  readonly etiqueta = input('Cantidad');

  protected cambiar(delta: number): void {
    const siguiente = Math.min(this.max(), Math.max(this.min(), this.valor() + delta));
    if (siguiente !== this.valor()) this.valor.set(siguiente);
  }
}
