import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { ToastService } from '../../services/toast.service';

/** Mensaje en español para mostrar al usuario (el backend ya manda `message` en español). */
export function mensajeError(err: unknown, porDefecto = 'No se pudo completar la acción.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'No hay conexión con el servidor. Intenta de nuevo en unos segundos.';
    const mensaje = err.error?.message;
    if (typeof mensaje === 'string' && mensaje.trim()) return mensaje;
    if (err.status === 403) return 'Tu rol no tiene permiso para esta acción.';
    if (err.status === 404) return 'No se encontró el registro.';
  }
  return porDefecto;
}

/** Errores por campo de un 400 de validación (`errores`: campo → mensaje). */
export function erroresDeCampo(err: unknown): Record<string, string> {
  if (err instanceof HttpErrorResponse && err.status === 400 && err.error?.errores) {
    return err.error.errores as Record<string, string>;
  }
  return {};
}

/** Fecha local en formato `YYYY-MM-DD` (para filtros `desde`/`hasta`). */
export function fechaISO(fecha = new Date()): string {
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mm}-${dd}`;
}

/** Suma días hábiles (lunes a viernes; no considera feriados). Plazo del Libro de Reclamaciones: 15. */
export function sumarDiasHabiles(desde: Date, dias: number): Date {
  const fecha = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  let restantes = dias;
  while (restantes > 0) {
    fecha.setDate(fecha.getDate() + 1);
    const dia = fecha.getDay();
    if (dia !== 0 && dia !== 6) restantes--;
  }
  return fecha;
}

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/**
 * Manejo común de errores HTTP en el panel: si el token venció (401) cierra la sesión y
 * lleva al login (volviendo luego a la misma página); en otro caso muestra el aviso.
 */
@Injectable({ providedIn: 'root' })
export class AdminErrores {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Devuelve el mensaje (para mostrarlo en la página) y avisa con un toast si `avisar`. */
  manejar(err: unknown, porDefecto?: string, avisar = true): string {
    if (err instanceof HttpErrorResponse && err.status === 401) {
      const volver = this.router.url;
      this.auth.logout();
      this.toast.info('Tu sesión venció. Ingresa de nuevo para continuar.');
      this.router.navigate(['/auth/login'], { queryParams: { volver } });
      return 'Tu sesión venció.';
    }
    const mensaje = mensajeError(err, porDefecto);
    if (avisar) this.toast.error(mensaje);
    return mensaje;
  }
}
