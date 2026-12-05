import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { FocusTrapDirective } from '../../shared/ui';

/**
 * Diálogo de confirmación del panel (acciones destructivas o irreversibles).
 *   @if (aEliminar()) {
 *     <app-confirmar-dialogo titulo="¿Eliminar producto?" mensaje="…" textoConfirmar="Eliminar"
 *       [procesando]="eliminando()" (confirmar)="eliminar()" (cancelar)="aEliminar.set(null)" />
 *   }
 */
@Component({
  selector: 'app-confirmar-dialogo',
  imports: [FocusTrapDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': '!procesando() && cancelar.emit()' },
  template: `
    <div class="lm-modal">
      <div class="lm-modal__backdrop" (click)="!procesando() && cancelar.emit()"></div>
      <div class="lm-modal__dialog adm-dialog" role="alertdialog" aria-modal="true"
           aria-labelledby="confirmar-titulo" aria-describedby="confirmar-texto" [appFocusTrap]="true">
        <h2 id="confirmar-titulo">{{ titulo() }}</h2>
        <p id="confirmar-texto" class="lm-muted m-0">{{ mensaje() }}</p>
        <ng-content />
        <div class="adm-dialog__actions">
          <button type="button" class="lm-btn lm-btn--outline lm-btn--sm" data-autofocus
                  [disabled]="procesando()" (click)="cancelar.emit()">Volver</button>
          <button type="button" class="lm-btn lm-btn--sm" [class.lm-btn--primary]="peligro()" [class.lm-btn--dark]="!peligro()"
                  [disabled]="procesando()" (click)="confirmar.emit()" data-confirmar>
            @if (procesando()) { <span class="lm-spinner" aria-hidden="true"></span> }
            {{ textoConfirmar() }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class ConfirmarDialogoComponent {
  readonly titulo = input.required<string>();
  readonly mensaje = input('');
  readonly textoConfirmar = input('Confirmar');
  readonly peligro = input(true);
  readonly procesando = input(false);
  readonly confirmar = output<void>();
  readonly cancelar = output<void>();
}
