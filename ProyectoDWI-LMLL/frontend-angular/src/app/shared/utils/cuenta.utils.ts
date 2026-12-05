import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import type { ApiError } from '../../models/auth.model';
import type { OrderStatus } from '../../models/payment';

// =============================================================
// Funciones puras de cuenta, compra y pedidos (con pruebas en cuenta.utils.spec.ts).
// =============================================================

// ---------- Sesión y redirecciones ----------

/**
 * Devuelve `volver` solo si es una ruta interna segura de la SPA
 * (empieza con "/", no es "//otro-sitio" ni una página de /auth). Si no, null.
 */
export function rutaSegura(volver: string | null | undefined): string | null {
  if (!volver) return null;
  const ruta = volver.trim();
  if (!ruta.startsWith('/') || ruta.startsWith('//') || ruta.startsWith('/\\')) return null;
  if (/^\/auth(\/|\?|$)/.test(ruta)) return null;
  return ruta;
}

/** A dónde ir después de ingresar: `?volver=` → panel (roles de personal) → inicio. */
export function destinoTrasLogin(volver: string | null | undefined, accesoPanel: boolean): string {
  return rutaSegura(volver) ?? (accesoPanel ? '/admin/dashboard' : '/');
}

// ---------- Errores de la API ----------

/** Mensaje en español para mostrar a partir de un error HTTP (usa `message` de la API). */
export function mensajeError(err: unknown, porDefecto = 'Ocurrió un error inesperado. Inténtalo de nuevo.'): string {
  if (err instanceof HttpErrorResponse || (typeof err === 'object' && err !== null && 'status' in err)) {
    const http = err as HttpErrorResponse;
    if (http.status === 0) return 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    if (http.status === 429) return 'Hiciste demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.';
    const cuerpo = http.error as ApiError | string | null;
    if (cuerpo && typeof cuerpo === 'object' && typeof cuerpo.message === 'string' && cuerpo.message.trim()) {
      return cuerpo.message;
    }
    if (http.status >= 500) return 'El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.';
  }
  return porDefecto;
}

/** Errores por campo de un 400 de validación (`errores`), o un objeto vacío. */
export function erroresDeCampo(err: unknown): Record<string, string> {
  const cuerpo = (err as HttpErrorResponse | null)?.error as ApiError | null;
  return cuerpo && typeof cuerpo === 'object' && cuerpo.errores ? cuerpo.errores : {};
}

// ---------- Validadores de formularios ----------

export const PATRON_DNI = /^\d{8}$/;
/** Celular peruano: 9 dígitos empezando con 9. */
export const PATRON_CELULAR = /^9\d{8}$/;
/** RUC: 11 dígitos que empiezan con 10, 15, 17 o 20. */
export const PATRON_RUC = /^(10|15|17|20)\d{9}$/;
export const PATRON_CODIGO_SEGUIMIENTO = /^LMLL-[A-Z0-9]{8}$/;

/** Validador de grupo: el control `confirmar` debe ser igual a `password`. */
export function coincidenContrasenas(campo = 'password', confirmacion = 'confirmar'): ValidatorFn {
  return (grupo: AbstractControl): ValidationErrors | null => {
    const a = grupo.get(campo)?.value ?? '';
    const b = grupo.get(confirmacion)?.value ?? '';
    return b && a !== b ? { noCoinciden: true } : null;
  };
}

/** Validador: campo opcional que, si tiene valor, debe cumplir el patrón. */
export function patronOpcional(patron: RegExp): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const valor = String(control.value ?? '').trim();
    return !valor || patron.test(valor) ? null : { pattern: true };
  };
}

/** Algoritmo de Luhn (número de tarjeta). */
export function luhnValido(numero: string): boolean {
  const digitos = numero.replace(/\D/g, '');
  if (digitos.length < 13 || digitos.length > 19) return false;
  let suma = 0;
  let doble = false;
  for (let i = digitos.length - 1; i >= 0; i--) {
    let d = Number(digitos[i]);
    if (doble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    suma += d;
    doble = !doble;
  }
  return suma % 10 === 0;
}

/** Vencimiento MM/AA válido y no pasado (la tarjeta vale hasta el fin de ese mes). */
export function vencimientoValido(valor: string, hoy = new Date()): 'ok' | 'formato' | 'vencida' {
  const m = /^(\d{2})\/(\d{2})$/.exec(valor.trim());
  if (!m) return 'formato';
  const mes = Number(m[1]);
  const anio = 2000 + Number(m[2]);
  if (mes < 1 || mes > 12) return 'formato';
  const finDeMes = new Date(anio, mes, 1); // primer día del mes siguiente
  return finDeMes > hoy ? 'ok' : 'vencida';
}

export function validadorTarjeta(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null =>
    !c.value ? null : luhnValido(String(c.value)) ? null : { tarjeta: true };
}

export function validadorVencimiento(): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => {
    if (!c.value) return null;
    const r = vencimientoValido(String(c.value));
    return r === 'ok' ? null : r === 'vencida' ? { vencida: true } : { formato: true };
  };
}

/** "4111111111111111" → "4111 1111 1111 1111" (máx. 19 dígitos). */
export function formatearTarjeta(valor: string): string {
  return valor.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');
}

/** "1229" → "12/29" mientras se escribe. */
export function formatearVencimiento(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** Marca por prefijo (solo para mostrar el icono). */
export function marcaTarjeta(numero: string): 'VISA' | 'MASTERCARD' | 'AMEX' | null {
  const d = numero.replace(/\D/g, '');
  if (/^4/.test(d)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'MASTERCARD';
  if (/^3[47]/.test(d)) return 'AMEX';
  return null;
}

/**
 * Normaliza lo que escribe el cliente en "Rastrear pedido":
 * " lmll-7k3f9q2m " → "LMLL-7K3F9Q2M"; "7K3F9Q2M" → "LMLL-7K3F9Q2M".
 */
export function normalizarCodigoSeguimiento(valor: string | null | undefined): string {
  const limpio = String(valor ?? '').toUpperCase().replace(/\s+/g, '');
  if (/^[A-Z0-9]{8}$/.test(limpio)) return `LMLL-${limpio}`;
  if (/^LMLL[A-Z0-9]{8}$/.test(limpio)) return `LMLL-${limpio.slice(4)}`;
  return limpio;
}

/** Separa un nombre completo en nombres y apellidos ("Ana María Pérez Díaz" → 2 + 2). */
export function separarNombre(completo: string | null | undefined): { nombres: string; apellidos: string } {
  const partes = String(completo ?? '').trim().split(/\s+/).filter(Boolean);
  if (partes.length <= 1) return { nombres: partes[0] ?? '', apellidos: '' };
  const corte = partes.length >= 4 ? 2 : 1;
  return { nombres: partes.slice(0, corte).join(' '), apellidos: partes.slice(corte).join(' ') };
}

// ---------- Pedidos ----------

/** Clase de `lm-badge` por estado (README → Badges). */
export function claseEstadoPedido(estado: OrderStatus | string): string {
  const clases: Record<string, string> = {
    PENDIENTE: 'lm-badge--warning',
    PAGADO: 'lm-badge--success',
    ENVIADO: 'lm-badge--accent',
    ENTREGADO: 'lm-badge--dark',
    CANCELADO: 'lm-badge--danger',
  };
  return `lm-badge ${clases[estado] ?? 'lm-badge--outline'}`;
}

/**
 * Fecha ISO sin zona del backend ("2026-12-03T21:56:07.740691", hora de Lima) → "3 dic. 2026, 21:56".
 * Con `conHora = false` solo la fecha.
 */
export function formatearFecha(iso: string | null | undefined, conHora = true): string {
  if (!iso) return '';
  const fecha = new Date(iso.replace(/(\.\d{3})\d+/, '$1'));
  if (Number.isNaN(fecha.getTime())) return '';
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(conHora ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
  }).format(fecha);
}

/** Monto en soles con 2 decimales: 173.8 → "S/ 173.80"; −1.98 → "−S/ 1.98". */
export function formatearSoles(monto: number | null | undefined): string {
  const n = Number(monto ?? 0) || 0;
  const texto = Math.abs(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? '−' : ''}S/ ${texto}`;
}
