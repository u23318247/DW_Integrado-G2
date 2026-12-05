const ORDEN_TALLAS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'UNICA', 'JUNIOR'];

/** Clave de comparación de una talla: sin espacios extremos, sin tildes y en mayúsculas. */
export function normalizarTalla(talla: string): string {
  return (talla ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Ordena tallas de forma natural (XS < S < M…, 28 < 30…, "35-38" < "39-42")
 * conservando el texto original y sin duplicados.
 */
export function ordenarTallas(tallas: string[]): string[] {
  const unicas = new Map<string, string>();
  for (const t of tallas ?? []) {
    const clave = normalizarTalla(t);
    if (clave && !unicas.has(clave)) unicas.set(clave, t.trim());
  }
  return [...unicas.entries()]
    .sort(([a], [b]) => compararTallas(a, b))
    .map(([, original]) => original);
}

function compararTallas(a: string, b: string): number {
  const ia = ORDEN_TALLAS.indexOf(a);
  const ib = ORDEN_TALLAS.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;

  const na = parseFloat(a);
  const nb = parseFloat(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, 'es');
}
