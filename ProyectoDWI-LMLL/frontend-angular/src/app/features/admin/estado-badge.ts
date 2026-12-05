import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { EstadoPedido, EstadoReclamacion } from '../../models/admin.model';
import { BADGE_ESTADO, BADGE_RECLAMACION, ETIQUETA_ESTADO, ETIQUETA_RECLAMACION } from './estado-pedido';

/** Badge del estado de un pedido: `<app-estado-pedido [estado]="p.estado" />`. */
@Component({
  selector: 'app-estado-pedido',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="lm-badge" [class]="clase()">{{ etiqueta() }}</span>`,
})
export class EstadoPedidoBadgeComponent {
  readonly estado = input.required<EstadoPedido>();
  protected readonly clase = computed(() => BADGE_ESTADO[this.estado()] ?? '');
  protected readonly etiqueta = computed(() => ETIQUETA_ESTADO[this.estado()] ?? this.estado());
}

/** Badge del estado de una reclamación. */
@Component({
  selector: 'app-estado-reclamacion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="lm-badge" [class]="clase()">{{ etiqueta() }}</span>`,
})
export class EstadoReclamacionBadgeComponent {
  readonly estado = input.required<EstadoReclamacion>();
  protected readonly clase = computed(() => BADGE_RECLAMACION[this.estado()] ?? '');
  protected readonly etiqueta = computed(() => ETIQUETA_RECLAMACION[this.estado()] ?? this.estado());
}
