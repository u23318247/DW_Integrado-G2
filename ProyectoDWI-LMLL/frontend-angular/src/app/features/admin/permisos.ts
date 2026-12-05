/**
 * Permisos del PANEL DE ADMINISTRACIÓN por rol.
 * Es un reflejo de la tabla "Roles y permisos" de docs/API.md: el backend es quien
 * realmente autoriza (403); aquí solo se decide qué secciones y acciones se MUESTRAN.
 */

export const ROL_ADMIN = 'ROLE_ADMIN';
export const ROL_VENDEDOR = 'ROLE_VENDEDOR';
export const ROL_ALMACENERO = 'ROLE_ALMACENERO';
export const ROL_REPARTIDOR = 'ROLE_REPARTIDOR';

export type RolPanel = typeof ROL_ADMIN | typeof ROL_VENDEDOR | typeof ROL_ALMACENERO | typeof ROL_REPARTIDOR;

/** Orden de prioridad para elegir el rol "principal" de un usuario. */
export const ROLES_DEL_PANEL: readonly RolPanel[] = [ROL_ADMIN, ROL_VENDEDOR, ROL_ALMACENERO, ROL_REPARTIDOR];

export const ETIQUETA_ROL: Record<RolPanel, string> = {
  ROLE_ADMIN: 'Administrador',
  ROLE_VENDEDOR: 'Ventas',
  ROLE_ALMACENERO: 'Almacén',
  ROLE_REPARTIDOR: 'Reparto',
};

export type Permiso =
  | 'panel.ver'
  | 'dashboard.indicadores'
  | 'productos.ver'
  | 'productos.editar'
  | 'productos.eliminar'
  | 'inventario.ver'
  | 'inventario.reabastecer'
  | 'pedidos.ver'
  | 'pedidos.cambiarEstado'
  | 'pedidos.entregarConPin'
  | 'pedidos.forzarEntregado'
  | 'comprobantes.ver'
  | 'reclamaciones.gestionar'
  | 'ingresos.ver';

const TODOS: readonly RolPanel[] = ROLES_DEL_PANEL;

/** Qué roles tienen cada permiso (ADMIN siempre está). */
export const PERMISOS: Record<Permiso, readonly RolPanel[]> = {
  'panel.ver': TODOS,
  'dashboard.indicadores': [ROL_ADMIN, ROL_VENDEDOR],
  'productos.ver': [ROL_ADMIN, ROL_VENDEDOR],
  'productos.editar': [ROL_ADMIN, ROL_VENDEDOR],
  'productos.eliminar': [ROL_ADMIN],
  'inventario.ver': [ROL_ADMIN, ROL_VENDEDOR, ROL_ALMACENERO],
  'inventario.reabastecer': [ROL_ADMIN, ROL_ALMACENERO],
  'pedidos.ver': TODOS,
  'pedidos.cambiarEstado': [ROL_ADMIN, ROL_VENDEDOR, ROL_REPARTIDOR],
  'pedidos.entregarConPin': [ROL_ADMIN, ROL_VENDEDOR, ROL_REPARTIDOR],
  'pedidos.forzarEntregado': [ROL_ADMIN],
  'comprobantes.ver': [ROL_ADMIN, ROL_VENDEDOR],
  'reclamaciones.gestionar': [ROL_ADMIN, ROL_VENDEDOR],
  'ingresos.ver': [ROL_ADMIN],
};

type Roles = readonly string[] | null | undefined;

export function tienePermiso(roles: Roles, permiso: Permiso): boolean {
  if (!roles?.length) return false;
  return PERMISOS[permiso].some((rol) => roles.includes(rol));
}

/** Roles que habilitan un permiso (para `rolGuard(...)`). */
export function rolesCon(permiso: Permiso): string[] {
  return [...PERMISOS[permiso]];
}

/** Rol del panel más alto del usuario (o null si no es personal). */
export function rolPrincipal(roles: Roles): RolPanel | null {
  return ROLES_DEL_PANEL.find((rol) => roles?.includes(rol)) ?? null;
}

// ---------- Secciones (menú lateral) ----------

export type IdSeccion = 'dashboard' | 'pedidos' | 'productos' | 'inventario' | 'reclamaciones' | 'ingresos';

export interface SeccionPanel {
  id: IdSeccion;
  ruta: string;
  etiqueta: string;
  /** Nombre de Bootstrap Icons sin `bi-`. */
  icono: string;
  grupo: 'Operación' | 'Catálogo' | 'Atención' | 'Finanzas';
  permiso: Permiso;
}

export const SECCIONES: readonly SeccionPanel[] = [
  { id: 'dashboard', ruta: '/admin/dashboard', etiqueta: 'Inicio', icono: 'grid-1x2', grupo: 'Operación', permiso: 'panel.ver' },
  { id: 'pedidos', ruta: '/admin/pedidos', etiqueta: 'Pedidos', icono: 'receipt', grupo: 'Operación', permiso: 'pedidos.ver' },
  { id: 'productos', ruta: '/admin/productos', etiqueta: 'Productos', icono: 'tag', grupo: 'Catálogo', permiso: 'productos.ver' },
  { id: 'inventario', ruta: '/admin/inventario', etiqueta: 'Stock', icono: 'box-seam', grupo: 'Catálogo', permiso: 'inventario.ver' },
  { id: 'reclamaciones', ruta: '/admin/reclamaciones', etiqueta: 'Reclamaciones', icono: 'journal-text', grupo: 'Atención', permiso: 'reclamaciones.gestionar' },
  { id: 'ingresos', ruta: '/admin/ingresos', etiqueta: 'Ingresos', icono: 'graph-up-arrow', grupo: 'Finanzas', permiso: 'ingresos.ver' },
];

/** Secciones visibles para los roles dados, en el orden del menú. */
export function seccionesPara(roles: Roles): SeccionPanel[] {
  return SECCIONES.filter((s) => tienePermiso(roles, s.permiso));
}

export interface GrupoMenu {
  titulo: SeccionPanel['grupo'];
  secciones: SeccionPanel[];
}

/** Secciones visibles agrupadas (los grupos vacíos no aparecen). */
export function menuPara(roles: Roles): GrupoMenu[] {
  const grupos: GrupoMenu[] = [];
  for (const seccion of seccionesPara(roles)) {
    let grupo = grupos.find((g) => g.titulo === seccion.grupo);
    if (!grupo) {
      grupo = { titulo: seccion.grupo, secciones: [] };
      grupos.push(grupo);
    }
    grupo.secciones.push(seccion);
  }
  return grupos;
}
