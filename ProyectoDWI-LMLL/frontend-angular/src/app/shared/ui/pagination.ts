import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

type Elemento = number | 'gap';

/**
 * Paginación accesible (1-based).
 *   <app-pagination [pagina]="2" [totalPaginas]="5" (cambiar)="irAPagina($event)" />
 */
@Component({
  selector: 'app-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (totalPaginas() > 1) {
      <nav aria-label="Paginación">
        <ul class="lm-pagination">
          <li>
            <button type="button" class="lm-pagination__item" [disabled]="pagina() <= 1"
                    (click)="cambiar.emit(pagina() - 1)" aria-label="Página anterior">
              <i class="bi bi-chevron-left" aria-hidden="true"></i>
            </button>
          </li>
          @for (el of elementos(); track $index) {
            <li>
              @if (el === 'gap') {
                <span class="lm-pagination__gap" aria-hidden="true">…</span>
              } @else {
                <button type="button" class="lm-pagination__item" [class.is-active]="el === pagina()"
                        [attr.aria-current]="el === pagina() ? 'page' : null"
                        [attr.aria-label]="'Página ' + el" (click)="el !== pagina() && cambiar.emit(el)">
                  {{ el }}
                </button>
              }
            </li>
          }
          <li>
            <button type="button" class="lm-pagination__item" [disabled]="pagina() >= totalPaginas()"
                    (click)="cambiar.emit(pagina() + 1)" aria-label="Página siguiente">
              <i class="bi bi-chevron-right" aria-hidden="true"></i>
            </button>
          </li>
        </ul>
      </nav>
    }
  `,
})
export class PaginationComponent {
  readonly pagina = input.required<number>();
  readonly totalPaginas = input.required<number>();
  readonly cambiar = output<number>();

  protected readonly elementos = computed<Elemento[]>(() => {
    const total = this.totalPaginas();
    const actual = this.pagina();
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const visibles = new Set([1, total, actual - 1, actual, actual + 1]);
    const lista: Elemento[] = [];
    let anterior = 0;
    for (let n = 1; n <= total; n++) {
      if (!visibles.has(n)) continue;
      if (n - anterior > 1) lista.push('gap');
      lista.push(n);
      anterior = n;
    }
    return lista;
  });
}
