import { Pipe, PipeTransform } from '@angular/core';
import { formatearFecha, formatearSoles } from '../utils/cuenta.utils';

/**
 * Montos oficiales en soles (lo que se cobra), sin conversión de moneda:
 *   {{ pedido.total | soles }} → "S/ 173.82"
 * Para precios del catálogo usa <app-price> (respeta PEN/USD).
 */
@Pipe({ name: 'soles' })
export class SolesPipe implements PipeTransform {
  transform(monto: number | null | undefined): string {
    return formatearSoles(monto);
  }
}

/** Fecha ISO del backend → "3 dic. 2026, 21:56". `{{ f | fechaLmll:false }}` sin hora. */
@Pipe({ name: 'fechaLmll' })
export class FechaLmllPipe implements PipeTransform {
  transform(iso: string | null | undefined, conHora = true): string {
    return formatearFecha(iso, conHora);
  }
}
