import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Estrellas de calificación (solo lectura).
 *   <app-rating [valor]="4.5" [total]="12" />
 */
@Component({
  selector: 'app-rating',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="lm-rating" role="img" [attr.aria-label]="etiqueta()">
      @for (tipo of estrellas(); track $index) {
        <i class="bi" [class]="'bi-' + tipo" aria-hidden="true"></i>
      }
      @if (total() !== null) {
        <span class="lm-rating__count" aria-hidden="true">({{ total() }})</span>
      }
    </span>
  `,
  styles: `
    .lm-rating { display: inline-flex; align-items: center; gap: 2px; color: var(--lm-accent); font-size: 0.875rem; }
    .lm-rating__count { margin-left: var(--lm-space-2); color: var(--lm-text-muted); font-size: var(--lm-text-xs); }
  `,
})
export class RatingComponent {
  readonly valor = input(0);
  readonly total = input<number | null>(null);

  protected readonly estrellas = computed(() => {
    const v = Math.max(0, Math.min(5, this.valor()));
    return Array.from({ length: 5 }, (_, i) =>
      v >= i + 1 ? 'star-fill' : v >= i + 0.5 ? 'star-half' : 'star',
    );
  });

  protected readonly etiqueta = computed(() => {
    const base = `${this.valor().toFixed(1)} de 5 estrellas`;
    const total = this.total();
    return total === null ? base : `${base}, ${total} ${total === 1 ? 'reseña' : 'reseñas'}`;
  });
}
