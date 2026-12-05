import { menuPara, rolPrincipal, rolesCon, seccionesPara, tienePermiso } from './permisos';
import { accionesPedido } from './estado-pedido';

const ADMIN = ['ROLE_ADMIN', 'ROLE_USER'];
const VENDEDOR = ['ROLE_VENDEDOR', 'ROLE_USER'];
const ALMACENERO = ['ROLE_ALMACENERO', 'ROLE_USER'];
const REPARTIDOR = ['ROLE_REPARTIDOR', 'ROLE_USER'];
const CLIENTE = ['ROLE_CLIENTE', 'ROLE_USER'];

const ids = (roles: string[]) => seccionesPara(roles).map((s) => s.id);

describe('Permisos del panel por rol', () => {
  it('ADMIN ve todas las secciones, incluidos ingresos y reclamaciones', () => {
    expect(ids(ADMIN)).toEqual(['dashboard', 'pedidos', 'productos', 'inventario', 'reclamaciones', 'ingresos']);
  });

  it('VENDEDOR: productos, stock, pedidos y reclamaciones, pero no ingresos', () => {
    expect(ids(VENDEDOR)).toEqual(['dashboard', 'pedidos', 'productos', 'inventario', 'reclamaciones']);
  });

  it('ALMACENERO: solo pedidos (para alistarlos) y stock', () => {
    expect(ids(ALMACENERO)).toEqual(['dashboard', 'pedidos', 'inventario']);
  });

  it('REPARTIDOR: solo inicio y pedidos', () => {
    expect(ids(REPARTIDOR)).toEqual(['dashboard', 'pedidos']);
  });

  it('CLIENTE o sin sesión no ven el panel', () => {
    expect(ids(CLIENTE)).toEqual([]);
    expect(seccionesPara(null)).toEqual([]);
    expect(tienePermiso(undefined, 'panel.ver')).toBe(false);
  });

  it('acciones sensibles: eliminar productos solo ADMIN; reabastecer ADMIN y ALMACENERO', () => {
    expect(tienePermiso(ADMIN, 'productos.eliminar')).toBe(true);
    expect(tienePermiso(VENDEDOR, 'productos.eliminar')).toBe(false);
    expect(tienePermiso(VENDEDOR, 'productos.editar')).toBe(true);
    expect(tienePermiso(ALMACENERO, 'inventario.reabastecer')).toBe(true);
    expect(tienePermiso(VENDEDOR, 'inventario.reabastecer')).toBe(false);
    expect(tienePermiso(REPARTIDOR, 'comprobantes.ver')).toBe(false);
    expect(rolesCon('ingresos.ver')).toEqual(['ROLE_ADMIN']);
  });

  it('agrupa el menú sin dejar grupos vacíos y elige el rol principal', () => {
    expect(menuPara(REPARTIDOR).map((g) => g.titulo)).toEqual(['Operación']);
    expect(menuPara(ADMIN).map((g) => g.titulo)).toEqual(['Operación', 'Catálogo', 'Atención', 'Finanzas']);
    expect(rolPrincipal(['ROLE_USER', 'ROLE_VENDEDOR'])).toBe('ROLE_VENDEDOR');
    expect(rolPrincipal(CLIENTE)).toBeNull();
  });
});

describe('Acciones sobre un pedido según rol y estado', () => {
  const destinos = (estado: Parameters<typeof accionesPedido>[0], roles: string[]) =>
    accionesPedido(estado, roles).map((a) => (a.tipo === 'pin' ? 'PIN' : a.destino));

  it('REPARTIDOR solo despacha (PAGADO → ENVIADO) y entrega con PIN', () => {
    expect(destinos('PAGADO', REPARTIDOR)).toEqual(['ENVIADO']);
    expect(destinos('ENVIADO', REPARTIDOR)).toEqual(['PIN']);
    expect(destinos('PENDIENTE', REPARTIDOR)).toEqual([]);
  });

  it('VENDEDOR puede cancelar pero no forzar ENTREGADO', () => {
    expect(destinos('PAGADO', VENDEDOR)).toEqual(['ENVIADO', 'CANCELADO']);
    expect(destinos('ENVIADO', VENDEDOR)).toEqual(['PIN']);
  });

  it('ADMIN además puede forzar ENTREGADO (con confirmación)', () => {
    const acciones = accionesPedido('ENVIADO', ADMIN);
    expect(acciones.map((a) => (a.tipo === 'pin' ? 'PIN' : a.destino))).toEqual(['PIN', 'ENTREGADO']);
    const forzar = acciones[1];
    expect(forzar.tipo === 'estado' && forzar.peligro && !!forzar.confirmar).toBe(true);
  });

  it('ALMACENERO solo ve; los estados finales no tienen acciones', () => {
    expect(destinos('PAGADO', ALMACENERO)).toEqual([]);
    expect(destinos('ENTREGADO', ADMIN)).toEqual([]);
    expect(destinos('CANCELADO', ADMIN)).toEqual([]);
  });
});
