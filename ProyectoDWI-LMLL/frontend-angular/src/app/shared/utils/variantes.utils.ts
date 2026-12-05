import { Producto, ProductoDetalle } from '../../models';
import { normalizarTalla, ordenarTallas } from './talla.utils';

/**
 * Lógica de variantes (color + talla) compartida por la tarjeta, la vista
 * rápida y el detalle de producto. Funciones puras: fáciles de probar.
 */

const mismaTalla = (a: string, b: string) => normalizarTalla(a) === normalizarTalla(b);
const mismoColor = (a: string, b: string) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

function variantes(p: Producto): ProductoDetalle[] {
  return p.variantes ?? [];
}

/** Colores del producto en el orden en que aparecen. */
export function coloresDe(p: Producto): string[] {
  const lista = variantes(p).length ? variantes(p).map((v) => v.color) : (p.colores ?? []);
  return [...new Set(lista.filter(Boolean).map((c) => c.trim()))];
}

/** Tallas del producto ordenadas (S, M, L… / 28, 30…). */
export function tallasDe(p: Producto): string[] {
  const lista = variantes(p).length ? variantes(p).map((v) => v.talla) : (p.tallas ?? []);
  return ordenarTallas(lista.filter(Boolean));
}

/** Suma del stock de todas las variantes. */
export function stockTotal(p: Producto): number {
  if (!variantes(p).length) return p.disponibilidad ? 1 : 0;
  return variantes(p).reduce((acc, v) => acc + Math.max(0, v.stock ?? 0), 0);
}

/** El producto se puede comprar: está habilitado y tiene stock en alguna variante. */
export function estaDisponible(p: Producto): boolean {
  return p.disponibilidad !== false && stockTotal(p) > 0;
}

/** Variantes que coinciden con el color y/o talla indicados. */
export function variantesCon(p: Producto, filtro: { color?: string; talla?: string }): ProductoDetalle[] {
  return variantes(p).filter(
    (v) =>
      (!filtro.color || mismoColor(v.color, filtro.color)) &&
      (!filtro.talla || mismaTalla(v.talla, filtro.talla)),
  );
}

/** Variante exacta para color + talla (si hay varias, la de mayor stock). */
export function buscarVariante(p: Producto, color: string, talla: string): ProductoDetalle | undefined {
  return variantesCon(p, { color, talla }).sort((a, b) => (b.stock ?? 0) - (a.stock ?? 0))[0];
}

/** Stock disponible para una combinación (o para todo el color si no hay talla). */
export function stockDe(p: Producto, color?: string, talla?: string): number {
  return variantesCon(p, { color, talla }).reduce((acc, v) => acc + Math.max(0, v.stock ?? 0), 0);
}

/** Precio más bajo entre las variantes con stock (o el precio base). */
export function precioDesde(p: Producto): number {
  const conStock = variantes(p).filter((v) => (v.stock ?? 0) > 0);
  const precios = (conStock.length ? conStock : variantes(p)).map((v) => Number(v.precioTotal));
  return precios.length ? Math.min(...precios) : Number(p.precioBase);
}

/** true si alguna variante cuesta más que otra (p. ej. recargo por talla grande). */
export function tienePreciosVariables(p: Producto): boolean {
  return new Set(variantes(p).map((v) => Number(v.precioTotal))).size > 1;
}

/** Primera combinación color + talla con stock, para preseleccionar en la vista. */
export function seleccionInicial(p: Producto): { color: string; talla: string } {
  const colores = coloresDe(p);
  const color = colores.find((c) => stockDe(p, c) > 0) ?? colores[0] ?? '';
  const tallas = tallasDe(p);
  const talla = tallas.find((t) => stockDe(p, color, t) > 0) ?? tallas[0] ?? '';
  return { color, talla };
}

/** URLs de imagen distintas del producto (producto + variantes). */
export function imagenesDe(p: Producto): string[] {
  return [...new Set([p.imagenUrl, ...variantes(p).map((v) => v.imagenUrl)].filter(Boolean))];
}

/** Descripción comercial (la de la primera variante, sin la "Línea …" interna). */
export function descripcionDe(p: Producto): string {
  const texto = variantes(p)[0]?.descripcion ?? '';
  // Tolera texto mal codificado ("LÃ­nea") hasta que se corrija en el backend.
  return texto.replace(/\s*L\S{1,3}nea [^.]+\.?\s*$/i, '').trim();
}
