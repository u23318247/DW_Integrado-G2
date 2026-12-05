import { Routes } from '@angular/router';
import { permisoGuard } from './admin.guards';

const t = (pagina: string) => `${pagina} · Panel | La Moda te Llama`;

/**
 * Rutas hijas de `/admin` (se cargan con loadChildren desde app.routes.ts).
 * Todas comparten AdminLayoutComponent (barra lateral + cabecera). Cada sección
 * exige su permiso (ver permisos.ts y la tabla "Roles y permisos" de docs/API.md).
 */
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./admin-layout/admin-layout').then((m) => m.AdminLayoutComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        title: t('Inicio'),
        canActivate: [permisoGuard('panel.ver')],
        loadComponent: () => import('./dashboard/dashboard').then((m) => m.AdminDashboardComponent),
      },
      {
        path: 'pedidos',
        title: t('Pedidos'),
        canActivate: [permisoGuard('pedidos.ver')],
        loadComponent: () => import('./pedidos/pedidos').then((m) => m.AdminPedidosComponent),
      },
      {
        path: 'pedidos/:id',
        title: t('Detalle del pedido'),
        canActivate: [permisoGuard('pedidos.ver')],
        loadComponent: () => import('./pedidos/pedido-detalle').then((m) => m.AdminPedidoDetalleComponent),
      },
      {
        path: 'productos',
        title: t('Productos'),
        canActivate: [permisoGuard('productos.ver')],
        loadComponent: () => import('./productos/productos').then((m) => m.AdminProductosComponent),
      },
      {
        path: 'productos/nuevo',
        title: t('Nuevo producto'),
        canActivate: [permisoGuard('productos.editar')],
        loadComponent: () => import('./productos/producto-form').then((m) => m.AdminProductoFormComponent),
      },
      {
        path: 'productos/:id',
        title: t('Editar producto'),
        canActivate: [permisoGuard('productos.editar')],
        loadComponent: () => import('./productos/producto-form').then((m) => m.AdminProductoFormComponent),
      },
      {
        path: 'inventario',
        title: t('Stock'),
        canActivate: [permisoGuard('inventario.ver')],
        loadComponent: () => import('./inventario/inventario').then((m) => m.AdminInventarioComponent),
      },
      {
        path: 'reclamaciones',
        title: t('Reclamaciones'),
        canActivate: [permisoGuard('reclamaciones.gestionar')],
        loadComponent: () => import('./reclamaciones/reclamaciones').then((m) => m.AdminReclamacionesComponent),
      },
      {
        path: 'ingresos',
        title: t('Ingresos'),
        canActivate: [permisoGuard('ingresos.ver')],
        loadComponent: () => import('./ingresos/ingresos').then((m) => m.AdminIngresosComponent),
      },
      { path: '**', redirectTo: 'dashboard' },
    ],
  },
];
