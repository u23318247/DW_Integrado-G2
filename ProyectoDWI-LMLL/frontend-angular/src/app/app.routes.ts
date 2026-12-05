import { Routes } from '@angular/router';
import { ROLES_PANEL, authGuard, invitadoGuard, rolGuard } from './guards/auth.guards';

const t = (pagina: string) => `${pagina} | La Moda te Llama`;

export const routes: Routes = [
  // ---- Tienda (fase 1) ----
  { path: '', title: 'La Moda te Llama | Streetwear peruano', loadComponent: () => import('./features/home/home').then(m => m.HomeComponent) },
  { path: 'productos', title: t('Colección'), loadComponent: () => import('./features/productos/productos').then(m => m.ProductosComponent) },
  { path: 'producto/:id', title: t('Producto'), loadComponent: () => import('./features/producto-detalle/producto-detalle').then(m => m.ProductoDetalleComponent) },
  { path: 'carrito', title: t('Tu bolsa'), loadComponent: () => import('./features/carrito/carrito').then(m => m.CarritoComponent) },

  // ---- Compra y cuenta ----
  { path: 'pago', canActivate: [authGuard], title: t('Pago'), loadComponent: () => import('./features/pago/pago').then(m => m.PagoComponent) },
  { path: 'pago-resultado', canActivate: [authGuard], title: t('Resultado del pago'), loadComponent: () => import('./features/pago-resultado/pago-resultado').then(m => m.PagoResultadoComponent) },
  { path: 'mis-pedidos', canActivate: [authGuard], title: t('Mis pedidos'), loadComponent: () => import('./features/mis-pedidos/mis-pedidos').then(m => m.MisPedidosComponent) },
  { path: 'seguimiento', title: t('Rastrear pedido'), loadComponent: () => import('./features/seguimiento/seguimiento').then(m => m.SeguimientoComponent) },
  { path: 'reclamaciones', title: t('Libro de reclamaciones'), loadComponent: () => import('./features/reclamaciones/reclamaciones').then(m => m.ReclamacionesComponent) },
  { path: 'auth/login', canActivate: [invitadoGuard], title: t('Ingresar'), loadComponent: () => import('./features/auth/login/login').then(m => m.LoginComponent) },
  { path: 'auth/registro', canActivate: [invitadoGuard], title: t('Crear cuenta'), loadComponent: () => import('./features/auth/registro/registro').then(m => m.RegistroComponent) },
  { path: 'auth/logout', title: t('Cerrar sesión'), loadComponent: () => import('./features/auth/logout/logout').then(m => m.LogoutComponent) },

  // ---- Administración: layout propio y rutas hijas con permisos por rol (features/admin/admin.routes.ts) ----
  { path: 'admin', canActivate: [rolGuard(...ROLES_PANEL)], loadChildren: () => import('./features/admin/admin.routes').then(m => m.ADMIN_ROUTES) },
  { path: '**', redirectTo: '' }
];
