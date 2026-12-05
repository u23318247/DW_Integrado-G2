import { EstadoPedido, EstadoReclamacion } from '../../models/admin.model';
import { ROL_ADMIN, ROL_REPARTIDOR, ROL_VENDEDOR, tienePermiso } from './permisos';

/**
 * Estados de pedido y transiciones que la SPA ofrece a cada rol.
 * Mismas reglas que el backend (docs/API.md → PATCH /api/admin/pedidos/{id}/estado):
 *   PENDIENTE → PAGADO | CANCELADO · PAGADO → ENVIADO | CANCELADO · ENVIADO → ENTREGADO
 *   REPARTIDOR solo pone ENVIADO · VENDEDOR no pone ENTREGADO (se usa el PIN) · ADMIN puede forzarlo.
 */

export const ESTADOS_PEDIDO: readonly EstadoPedido[] = ['PENDIENTE', 'PAGADO', 'ENVIADO', 'ENTREGADO', 'CANCELADO'];

export const ETIQUETA_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  ENVIADO: 'En camino',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

/** Clase de `lm-badge` sugerida por el sistema de diseño para cada estado. */
export const BADGE_ESTADO: Record<EstadoPedido, string> = {
  PENDIENTE: 'lm-badge--warning',
  PAGADO: 'lm-badge--success',
  ENVIADO: 'lm-badge--accent',
  ENTREGADO: 'lm-badge--dark',
  CANCELADO: 'lm-badge--danger',
};

export const TRANSICIONES: Record<EstadoPedido, readonly EstadoPedido[]> = {
  PENDIENTE: ['PAGADO', 'CANCELADO'],
  PAGADO: ['ENVIADO', 'CANCELADO'],
  ENVIADO: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADO: [],
};

export type AccionPedido =
  | { tipo: 'estado'; destino: EstadoPedido; etiqueta: string; icono: string; peligro: boolean; confirmar?: string }
  | { tipo: 'pin'; etiqueta: string; icono: string };

const ACCION_ESTADO: Record<EstadoPedido, { etiqueta: string; icono: string; confirmar?: string }> = {
  PENDIENTE: { etiqueta: 'Volver a pendiente', icono: 'hourglass' },
  PAGADO: { etiqueta: 'Marcar como pagado', icono: 'cash-coin' },
  ENVIADO: { etiqueta: 'Despachar (en camino)', icono: 'truck' },
  ENTREGADO: {
    etiqueta: 'Marcar entregado sin PIN',
    icono: 'check2-all',
    confirmar: 'El pedido quedará ENTREGADO sin validar el PIN del cliente. Úsalo solo si ya confirmaste la entrega.',
  },
  CANCELADO: {
    etiqueta: 'Cancelar pedido',
    icono: 'x-circle',
    confirmar: 'El pedido se cancelará y sus prendas volverán al stock. Esta acción no se puede deshacer.',
  },
};

/** Acciones que el rol puede ejecutar sobre un pedido en `estado` (vacío = solo lectura). */
export function accionesPedido(estado: EstadoPedido, roles: readonly string[] | null | undefined): AccionPedido[] {
  if (!roles?.length || !tienePermiso(roles, 'pedidos.cambiarEstado')) return [];
  const esAdmin = roles.includes(ROL_ADMIN);
  const esVendedor = roles.includes(ROL_VENDEDOR);
  const esRepartidor = roles.includes(ROL_REPARTIDOR);
  const acciones: AccionPedido[] = [];

  if (estado === 'ENVIADO' && tienePermiso(roles, 'pedidos.entregarConPin')) {
    acciones.push({ tipo: 'pin', etiqueta: 'Confirmar entrega con PIN', icono: 'shield-check' });
  }
  for (const destino of TRANSICIONES[estado]) {
    const puede =
      destino === 'ENTREGADO'
        ? tienePermiso(roles, 'pedidos.forzarEntregado')
        : esAdmin || esVendedor || (esRepartidor && destino === 'ENVIADO');
    if (!puede) continue;
    const info = ACCION_ESTADO[destino];
    acciones.push({
      tipo: 'estado',
      destino,
      etiqueta: info.etiqueta,
      icono: info.icono,
      peligro: destino === 'CANCELADO' || destino === 'ENTREGADO',
      confirmar: info.confirmar,
    });
  }
  return acciones;
}

// ---------- Reclamaciones ----------

export const ESTADOS_RECLAMACION: readonly EstadoReclamacion[] = ['PENDIENTE', 'EN_REVISION', 'ATENDIDO'];

export const ETIQUETA_RECLAMACION: Record<EstadoReclamacion, string> = {
  PENDIENTE: 'Pendiente',
  EN_REVISION: 'En revisión',
  ATENDIDO: 'Atendido',
};

export const BADGE_RECLAMACION: Record<EstadoReclamacion, string> = {
  PENDIENTE: 'lm-badge--warning',
  EN_REVISION: 'lm-badge--accent',
  ATENDIDO: 'lm-badge--success',
};
