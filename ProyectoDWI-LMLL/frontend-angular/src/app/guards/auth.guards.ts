import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ROLES_PANEL as ROLES_DEL_PANEL } from '../models/auth.model';
import { AuthService } from '../services/auth.service';
import { destinoTrasLogin } from '../shared/utils/cuenta.utils';

/** Roles que pueden entrar al panel de administración. */
export const ROLES_PANEL = [...ROLES_DEL_PANEL];

/**
 * Requiere sesión iniciada. Si no la hay, lleva al login y recuerda la página
 * a la que se quería entrar en `?volver=` para regresar después de ingresar.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  // getToken() cierra la sesión local si el token ya venció.
  if (auth.isLoggedIn() && auth.getToken()) return true;
  return inject(Router).createUrlTree(['/auth/login'], { queryParams: { volver: state.url } });
};

/**
 * Requiere sesión y al menos uno de los roles indicados.
 * Uso en rutas: `canActivate: [rolGuard('ROLE_ADMIN', 'ROLE_VENDEDOR')]`.
 * Sin sesión → login; con sesión pero sin el rol → inicio de la tienda.
 */
export const rolGuard = (...roles: string[]): CanActivateFn => (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const usuario = auth.getToken() ? auth.currentUser() : null;
  if (!usuario) {
    return router.createUrlTree(['/auth/login'], { queryParams: { volver: state.url } });
  }
  return roles.some((rol) => usuario.roles.includes(rol)) ? true : router.createUrlTree(['/']);
};

/**
 * Solo para visitantes sin sesión (login y registro). Con sesión iniciada lleva
 * a `?volver=` o, si no hay, al panel (personal) o al inicio (clientes).
 */
export const invitadoGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  if (!auth.isLoggedIn() || !auth.getToken()) return true;
  const destino = destinoTrasLogin(route.queryParamMap.get('volver'), auth.hasPanelAccess());
  return inject(Router).parseUrl(destino);
};
