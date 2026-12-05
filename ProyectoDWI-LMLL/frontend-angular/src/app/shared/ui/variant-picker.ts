import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { Producto } from '../../models';
import { coloresDe, esColorClaro, obtenerHexColor, stockDe, tallasDe } from '../utils';

let siguienteId = 0;

/**
 * Selección de color y talla según las variantes con stock.
 * Usa radios nativos (navegación con flechas incluida) con estilo de marca.
 *   <app-variant-picker [producto]="p" [(color)]="color" [(talla)]="talla" />
 * Lo comparten el detalle de producto y la vista rápida.
 */
@Component({
  selector: 'app-variant-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (colores().length) {
      <fieldset class="lm-variant">
        <legend class="lm-variant__legend">
          Color: <strong>{{ color() || 'elige uno' }}</strong>
        </legend>
        <div class="lm-variant__options">
          @for (c of colores(); track c) {
            <label class="lm-variant__option" [title]="c">
              <input type="radio" class="lm-visually-hidden" [name]="grupo + '-color'" [value]="c"
                     [checked]="c === color()" [disabled]="!colorConStock(c)" (change)="elegirColor(c)" />
              <span class="lm-swatch" [class.is-selected]="c === color()" [class.is-light]="claro(c)"
                    [style.--swatch]="hex(c)" aria-hidden="true"></span>
              <span class="lm-visually-hidden">{{ c }}{{ colorConStock(c) ? '' : ' (agotado)' }}</span>
            </label>
          }
        </div>
      </fieldset>
    }

    @if (tallas().length) {
      <fieldset class="lm-variant">
        <legend class="lm-variant__legend">
          Talla: <strong>{{ talla() || 'elige una' }}</strong>
        </legend>
        <div class="lm-variant__options">
          @for (t of tallas(); track t) {
            <label class="lm-variant__option">
              <input type="radio" class="lm-visually-hidden" [name]="grupo + '-talla'" [value]="t"
                     [checked]="t === talla()" [disabled]="!tallaConStock(t)" (change)="talla.set(t)" />
              <span class="lm-size" [class.is-selected]="t === talla()" [class.is-disabled]="!tallaConStock(t)">
                {{ t }}<span class="lm-visually-hidden">{{ tallaConStock(t) ? '' : ' (agotada)' }}</span>
              </span>
            </label>
          }
        </div>
      </fieldset>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--lm-space-5); }
    .lm-variant { margin: 0; padding: 0; border: 0; min-width: 0; }
    .lm-variant__legend {
      float: none; width: auto; margin: 0 0 var(--lm-space-3); padding: 0;
      font-size: var(--lm-text-sm); color: var(--lm-text-muted);
      strong { color: var(--lm-text); font-weight: 600; }
    }
    .lm-variant__options { display: flex; flex-wrap: wrap; gap: var(--lm-space-2); }
    .lm-variant__option { position: relative; display: inline-flex; cursor: pointer; }
    .lm-variant__option input:focus-visible + .lm-swatch,
    .lm-variant__option input:focus-visible + .lm-size { outline: 2px solid var(--lm-focus); outline-offset: 2px; }
    .lm-variant__option input:disabled + * { cursor: not-allowed; }
    .lm-swatch.is-light { border-color: var(--lm-border-strong); }
  `,
})
export class VariantPickerComponent {
  readonly producto = input.required<Producto>();
  readonly color = model('');
  readonly talla = model('');

  protected readonly grupo = `variante-${siguienteId++}`;
  protected readonly colores = computed(() => coloresDe(this.producto()));
  protected readonly tallas = computed(() => tallasDe(this.producto()));
  private readonly tieneVariantes = computed(() => (this.producto().variantes ?? []).length > 0);

  protected colorConStock(color: string): boolean {
    return !this.tieneVariantes() || stockDe(this.producto(), color) > 0;
  }

  protected tallaConStock(talla: string): boolean {
    return !this.tieneVariantes() || stockDe(this.producto(), this.color() || undefined, talla) > 0;
  }

  /** Al cambiar de color, si la talla elegida no existe en ese color se elige la primera disponible. */
  protected elegirColor(color: string): void {
    this.color.set(color);
    if (!this.tallaConStock(this.talla())) {
      const primera = this.tallas().find((t) => this.tallaConStock(t));
      this.talla.set(primera ?? '');
    }
  }

  protected hex(color: string): string {
    return obtenerHexColor(color);
  }

  protected claro(color: string): boolean {
    return esColorClaro(color);
  }
}
