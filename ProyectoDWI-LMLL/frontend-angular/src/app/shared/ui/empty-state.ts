import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Estado vacío / sin resultados / error, con acciones proyectadas.
 *   <app-empty-state icono="bag" titulo="Tu bolsa está vacía" mensaje="...">
 *     <a class="lm-btn lm-btn--dark" routerLink="/productos">Ver colección</a>
 *   </app-empty-state>
 * `icono` es el nombre de Bootstrap Icons sin el prefijo "bi-".
 */
@Component({
  selector: 'app-empty-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lm-empty" [attr.role]="rol()">
      <span class="lm-empty__icon" aria-hidden="true"><i class="bi" [class]="'bi-' + icono()"></i></span>
      <h2 class="lm-empty__title">{{ titulo() }}</h2>
      @if (mensaje()) {
        <p class="lm-empty__text">{{ mensaje() }}</p>
      }
      <div class="lm-empty__actions"><ng-content /></div>
    </div>
  `,
})
export class EmptyStateComponent {
  readonly icono = input('search');
  readonly titulo = input.required<string>();
  readonly mensaje = input('');
  /** Usa 'alert' para errores que deben anunciarse. */
  readonly rol = input<'status' | 'alert' | null>(null);
}
