import { ChangeDetectionStrategy, Component, booleanAttribute, input } from '@angular/core';
import { PasoPedido } from '../../models/payment';

/**
 * Línea de tiempo del estado de un pedido (`pasos` de PedidoDTO o de /api/seguimiento).
 *   <app-order-timeline [pasos]="pedido.pasos" />          (vertical)
 *   <app-order-timeline [pasos]="pasos" horizontal />      (horizontal desde md)
 */
@Component({
  selector: 'app-order-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="lm-timeline" [class.lm-timeline--h]="horizontal()" aria-label="Estado del pedido">
      @for (paso of pasos(); track paso.estado) {
        <li
          class="lm-timeline__step"
          [class.is-done]="paso.completado"
          [class.is-current]="paso.actual"
          [class.is-cancel]="paso.estado === 'CANCELADO'"
          [attr.aria-current]="paso.actual ? 'step' : null"
        >
          <span class="lm-timeline__dot" aria-hidden="true">
            @if (paso.estado === 'CANCELADO') {
              <i class="bi bi-x-lg"></i>
            } @else if (paso.completado) {
              <i class="bi bi-check-lg"></i>
            }
          </span>
          <span class="lm-timeline__text">
            <span class="lm-timeline__title">{{ paso.titulo }}</span>
            <span class="lm-visually-hidden">
              {{ paso.actual ? '(estado actual)' : paso.completado ? '(completado)' : '(pendiente)' }}
            </span>
          </span>
        </li>
      }
    </ol>
  `,
  styles: `
    .lm-timeline {
      --dot: 26px;
      display: flex;
      flex-direction: column;
      gap: var(--lm-space-4);
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lm-timeline__step {
      position: relative;
      display: flex;
      align-items: center;
      gap: var(--lm-space-3);
      color: var(--lm-text-subtle);
    }
    .lm-timeline__step:not(:last-child)::after {
      content: '';
      position: absolute;
      top: var(--dot);
      left: calc(var(--dot) / 2 - 1px);
      width: 2px;
      height: var(--lm-space-4);
      background: var(--lm-border-strong);
    }
    .lm-timeline__step.is-done:not(:last-child)::after {
      background: var(--lm-success);
    }
    .lm-timeline__dot {
      flex-shrink: 0;
      display: grid;
      place-items: center;
      width: var(--dot);
      height: var(--dot);
      border: 2px solid var(--lm-border-strong);
      border-radius: 50%;
      background: var(--lm-bg);
      font-size: 0.8rem;
    }
    .is-done .lm-timeline__dot {
      border-color: var(--lm-success);
      background: var(--lm-success);
      color: #fff;
    }
    .is-current .lm-timeline__dot {
      box-shadow: 0 0 0 4px var(--lm-success-soft);
    }
    .is-cancel .lm-timeline__dot {
      border-color: var(--lm-danger);
      background: var(--lm-danger);
      color: #fff;
    }
    .is-done,
    .is-current,
    .is-cancel {
      color: var(--lm-text);
    }
    .lm-timeline__title {
      font-size: var(--lm-text-sm);
    }
    .is-current .lm-timeline__title {
      font-weight: 600;
    }
    @media (min-width: 768px) {
      .lm-timeline--h {
        flex-direction: row;
        gap: 0;
      }
      .lm-timeline--h .lm-timeline__step {
        flex: 1 1 0;
        flex-direction: column;
        text-align: center;
      }
      .lm-timeline--h .lm-timeline__step:not(:last-child)::after {
        top: calc(var(--dot) / 2 - 1px);
        left: calc(50% + var(--dot) / 2 + 4px);
        width: calc(100% - var(--dot) - 8px);
        height: 2px;
      }
    }
  `,
})
export class OrderTimelineComponent {
  readonly pasos = input.required<PasoPedido[]>();
  readonly horizontal = input(false, { transform: booleanAttribute });
}
