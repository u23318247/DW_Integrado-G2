import { IngresosDTO } from '../../../models/admin.model';
import { MESES } from '../admin-util';

/** Funciones puras del reporte de ingresos (agrupación, escala del gráfico y CSV). */

export type Agrupacion = 'dia' | 'semana' | 'mes';

export interface Barra {
  /** Texto corto bajo la barra ("5", "Sem 2", "Ene"). */
  etiqueta: string;
  /** Texto completo para tooltip, tabla y CSV ("5 de diciembre de 2026"). */
  etiquetaLarga: string;
  total: number;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * Convierte la respuesta de `/api/admin/ingresos` en barras:
 *  - mes: 12 puntos del año (vienen así de la API);
 *  - dia: un punto por día del mes (vienen así de la API);
 *  - semana: los días del mes agrupados en tramos de 7 (1–7, 8–14, 15–21, 22–28, 29–fin).
 */
export function barrasDesde(dto: IngresosDTO, agrupacion: Agrupacion): Barra[] {
  const puntos = dto.puntos ?? [];
  if (agrupacion === 'mes') {
    return puntos.map((p, i) => ({
      etiqueta: p.etiqueta,
      etiquetaLarga: `${MESES[i] ?? p.etiqueta} ${dto.anio}`,
      total: redondear(Number(p.total) || 0),
    }));
  }
  const mes = (dto.mes ?? 1) - 1;
  const nombreMes = (MESES[mes] ?? '').toLowerCase();
  if (agrupacion === 'dia') {
    return puntos.map((p) => ({
      etiqueta: p.etiqueta,
      etiquetaLarga: `${p.etiqueta} de ${nombreMes} de ${dto.anio}`,
      total: redondear(Number(p.total) || 0),
    }));
  }
  const semanas: Barra[] = [];
  for (let inicio = 0; inicio < puntos.length; inicio += 7) {
    const tramo = puntos.slice(inicio, inicio + 7);
    const desde = tramo[0].etiqueta;
    const hasta = tramo[tramo.length - 1].etiqueta;
    semanas.push({
      etiqueta: `Sem ${semanas.length + 1}`,
      etiquetaLarga: `Del ${desde} al ${hasta} de ${nombreMes} de ${dto.anio}`,
      total: redondear(tramo.reduce((s, p) => s + (Number(p.total) || 0), 0)),
    });
  }
  return semanas;
}

/** Tope "redondo" del eje y 4 marcas (0 incluido): 173.8 → tope 200, marcas [0, 50, 100, 150, 200]. */
export function escala(maximo: number): { tope: number; marcas: number[] } {
  if (!(maximo > 0)) return { tope: 100, marcas: [0, 25, 50, 75, 100] };
  const paso = pasoBonito(maximo / 4);
  const tope = paso * Math.ceil(maximo / paso);
  const marcas: number[] = [];
  for (let v = 0; v <= tope + paso / 2; v += paso) marcas.push(redondear(v));
  return { tope, marcas };
}

function pasoBonito(bruto: number): number {
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const fraccion = bruto / potencia;
  const bonito = fraccion <= 1 ? 1 : fraccion <= 2 ? 2 : fraccion <= 2.5 ? 2.5 : fraccion <= 5 ? 5 : 10;
  return bonito * potencia;
}

/** CSV (separador coma, UTF-8 con BOM para que Excel respete las tildes). */
export function aCsv(barras: Barra[], encabezado = 'Periodo'): string {
  const escapar = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const filas = barras.map((b) => `${escapar(b.etiquetaLarga)},${b.total.toFixed(2)}`);
  const total = barras.reduce((s, b) => s + b.total, 0);
  return '﻿' + [`${encabezado},Ingresos (PEN)`, ...filas, `Total,${total.toFixed(2)}`].join('\r\n') + '\r\n';
}
