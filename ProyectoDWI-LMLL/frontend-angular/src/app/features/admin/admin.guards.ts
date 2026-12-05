import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { rolGuard } from '../../guards/auth.guards';
import { Permiso, rolesCon, tienePermiso } from './permisos';

/**
 * Guard de una sección del panel: `rolGuard(...)` con los roles que tienen el permiso.
 * - Sin sesión → login (con `?volver=`).
 * - Cliente → inicio de la tienda.
 * - Personal sin ese permiso (p. ej. REPARTIDOR en /admin/productos) → inicio del panel,
 *   en lugar de sacarlo a la tienda.
 */
export const permisoGuard =
  (permiso: Permiso): CanActivateFn =>
  (route, state) => {
    const auth = inject(AuthService);
    const usuario = auth.currentUser();
    if (usuario && auth.hasPanelAccess() && !tienePermiso(usuario.roles, permiso)) {
      return inject(Router).createUrlTree(['/admin/dashboard']);
    }
    return rolGuard(...rolesCon(permiso))(route, state);
  };
