import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';

/** Rutas donde un 401 significa "credenciales incorrectas", no "sesión vencida". */
const RUTAS_DE_INGRESO = /\/api\/auth\/(login|registro|google)(\/|\?|$)/;

/** Evita varios avisos/redirecciones cuando fallan varias peticiones a la vez. */
let ultimoRedireccionamiento = 0;

/**
 * Agrega `Authorization: Bearer <token>` a las llamadas a la API.
 * Si la API responde 401 (token vencido, inválido o ausente en una ruta protegida),
 * cierra la sesión local y lleva al login con `?volver=<página actual>`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  const esApi = req.url.startsWith('/api') || req.url.includes('/api/');
  const token = esApi ? auth.getToken() : null;
  const peticion = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(peticion).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && esApi && !RUTAS_DE_INGRESO.test(req.url)) {
        const teniaSesion = !!token || auth.sesionExpirada();
        auth.cerrarSesionLocal(teniaSesion);
        const ahora = Date.now();
        if (!router.url.startsWith('/auth/') && ahora - ultimoRedireccionamiento > 3000) {
          ultimoRedireccionamiento = ahora;
          toast.info(teniaSesion ? 'Tu sesión expiró. Ingresa de nuevo para continuar.' : 'Ingresa a tu cuenta para continuar.');
          router.navigate(['/auth/login'], { queryParams: { volver: router.url } });
        }
      }
      return throwError(() => err);
    }),
  );
};

/** Solo para pruebas: reinicia el control de redirecciones. */
export function reiniciarInterceptorAuth(): void {
  ultimoRedireccionamiento = 0;
}
