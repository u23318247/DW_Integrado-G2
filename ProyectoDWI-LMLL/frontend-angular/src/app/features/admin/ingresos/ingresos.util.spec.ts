import { IngresosDTO } from '../../../models/admin.model';
import { sumarDiasHabiles } from '../admin-util';
import { aCsv, barrasDesde, escala } from './ingresos.util';

function mensual(totales: number[]): IngresosDTO {
  return {
    anio: 2026,
    mes: 12,
    periodo: 'MENSUAL',
    total: totales.reduce((a, b) => a + b, 0),
    puntos: totales.map((total, i) => ({ etiqueta: String(i + 1), total })),
  };
}

describe('Ingresos: agrupación, escala y CSV', () => {
  it('agrupa los días del mes en semanas de 7 días', () => {
    const totales = Array.from({ length: 31 }, (_, i) => (i === 3 ? 173.82 : i === 9 ? 10 : 0));
    const semanas = barrasDesde(mensual(totales), 'semana');
    expect(semanas.map((s) => s.etiqueta)).toEqual(['Sem 1', 'Sem 2', 'Sem 3', 'Sem 4', 'Sem 5']);
    expect(semanas[0].total).toBe(173.82);
    expect(semanas[1].total).toBe(10);
    expect(semanas[4].etiquetaLarga).toBe('Del 29 al 31 de diciembre de 2026');
  });

  it('por día conserva los puntos y por mes usa el nombre completo', () => {
    expect(barrasDesde(mensual([1, 2, 3]), 'dia')[2]).toEqual({ etiqueta: '3', etiquetaLarga: '3 de diciembre de 2026', total: 3 });
    const anual: IngresosDTO = { anio: 2026, mes: null, periodo: 'ANUAL', total: 5, puntos: [{ etiqueta: 'Ene', total: 5 }] };
    expect(barrasDesde(anual, 'mes')[0].etiquetaLarga).toBe('Enero 2026');
  });

  it('calcula un tope redondo para el eje', () => {
    expect(escala(173.82)).toEqual({ tope: 200, marcas: [0, 50, 100, 150, 200] });
    expect(escala(833.9).tope).toBe(1000);
    expect(escala(0).tope).toBe(100);
  });

  it('exporta CSV con BOM, encabezado, comillas cuando hace falta y total', () => {
    const csv = aCsv([
      { etiqueta: '1', etiquetaLarga: 'Del 1 al 7, prueba', total: 10 },
      { etiqueta: '2', etiquetaLarga: 'Semana 2', total: 5.5 },
    ], 'Semana');
    expect(csv.startsWith('﻿Semana,Ingresos (PEN)\r\n')).toBe(true);
    expect(csv).toContain('"Del 1 al 7, prueba",10.00');
    expect(csv.trim().endsWith('Total,15.50')).toBe(true);
  });

  it('suma días hábiles para el plazo del libro de reclamaciones', () => {
    // Viernes 4/12/2026 + 15 días hábiles = viernes 25/12/2026 (sin contar feriados)
    const vence = sumarDiasHabiles(new Date(2026, 11, 4, 22, 0), 15);
    expect([vence.getFullYear(), vence.getMonth() + 1, vence.getDate()]).toEqual([2026, 12, 25]);
  });
});
