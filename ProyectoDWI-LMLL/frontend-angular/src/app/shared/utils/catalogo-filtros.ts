import { Params } from '@angular/router';
import { Producto } from '../../models';
import { slugify } from './slug.utils';
import { coloresDe, estaDisponible, precioDesde } from './variantes.utils';

/**
 * Filtros del catálogo sincronizados con la URL:
 *   /productos?categoria=polos&genero=hombre&q=jean&min=50&max=150&orden=precio-asc&pagina=2
 * La URL es la única fuente de verdad: el header, el footer y el home solo
 * enlazan con query params y la página de productos los interpreta aquí.
 */

export type OrdenCatalogo = 'relevancia' | 'novedades' | 'precio-asc' | 'precio-desc' | 'nombre';
export type GeneroCatalogo = '' | 'hombre' | 'mujer' | 'unisex';

export interface FiltrosCatalogo {
  /** Texto de búsqueda libre. */
  q: string;
  /** Slug de la categoría (`slugify(categoria.nombre)`), '' = todas. */
  categoria: string;
  genero: GeneroCatalogo;
  min: number | null;
  max: number | null;
  orden: OrdenCatalogo;
  /** Página 1-based. */
  pagina: number;
  /** Solo productos con stock. */
  disponible: boolean;
  /** Solo favoritos (WishlistService). */
  favoritos: boolean;
}

export const FILTROS_VACIOS: FiltrosCatalogo = {
  q: '',
  categoria: '',
  genero: '',
  min: null,
  max: null,
  orden: 'relevancia',
  pagina: 1,
  disponible: false,
  favoritos: false,
};

export const PRODUCTOS_POR_PAGINA = 12;

export const GENEROS: { valor: GeneroCatalogo; etiqueta: string }[] = [
  { valor: 'hombre', etiqueta: 'Hombre' },
  { valor: 'mujer', etiqueta: 'Mujer' },
  { valor: 'unisex', etiqueta: 'Unisex' },
];

export const ORDENES: { valor: OrdenCatalogo; etiqueta: string }[] = [
  { valor: 'relevancia', etiqueta: 'Recomendados' },
  { valor: 'novedades', etiqueta: 'Novedades' },
  { valor: 'precio-asc', etiqueta: 'Precio: menor a mayor' },
  { valor: 'precio-desc', etiqueta: 'Precio: mayor a menor' },
  { valor: 'nombre', etiqueta: 'Nombre: A – Z' },
];

export const RANGOS_PRECIO: { etiqueta: string; min: number | null; max: number | null }[] = [
  { etiqueta: 'Hasta S/ 50', min: null, max: 50 },
  { etiqueta: 'S/ 50 – S/ 100', min: 50, max: 100 },
  { etiqueta: 'S/ 100 – S/ 150', min: 100, max: 150 },
  { etiqueta: 'Más de S/ 150', min: 150, max: null },
];

const ORDENES_VALIDOS = new Set(ORDENES.map((o) => o.valor));
const GENEROS_VALIDOS = new Set(GENEROS.map((g) => g.valor));

function numeroOpcional(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Convierte los query params de la URL en filtros válidos (tolera valores basura). */
export function leerFiltros(params: Params): FiltrosCatalogo {
  const genero = slugify(String(params['genero'] ?? '')) as GeneroCatalogo;
  const orden = String(params['orden'] ?? '') as OrdenCatalogo;
  const pagina = Math.floor(Number(params['pagina']));
  return {
    q: String(params['q'] ?? '').trim(),
    categoria: slugify(String(params['categoria'] ?? '')),
    genero: GENEROS_VALIDOS.has(genero) ? genero : '',
    min: numeroOpcional(params['min']),
    max: numeroOpcional(params['max']),
    orden: ORDENES_VALIDOS.has(orden) ? orden : 'relevancia',
    pagina: Number.isFinite(pagina) && pagina > 0 ? pagina : 1,
    disponible: params['disponible'] === '1' || params['disponible'] === 'true',
    favoritos: params['favoritos'] === '1' || params['favoritos'] === 'true',
  };
}

/**
 * Convierte filtros en query params. Los valores por defecto se envían como
 * `null` para que Angular los quite de la URL (con queryParamsHandling 'merge').
 */
export function aQueryParams(f: Partial<FiltrosCatalogo>): Params {
  const p: Params = {};
  if ('q' in f) p['q'] = f.q || null;
  if ('categoria' in f) p['categoria'] = f.categoria || null;
  if ('genero' in f) p['genero'] = f.genero || null;
  if ('min' in f) p['min'] = f.min ?? null;
  if ('max' in f) p['max'] = f.max ?? null;
  if ('orden' in f) p['orden'] = f.orden && f.orden !== 'relevancia' ? f.orden : null;
  if ('pagina' in f) p['pagina'] = f.pagina && f.pagina > 1 ? f.pagina : null;
  if ('disponible' in f) p['disponible'] = f.disponible ? 1 : null;
  if ('favoritos' in f) p['favoritos'] = f.favoritos ? 1 : null;
  return p;
}

/** Cantidad de filtros activos (sin contar orden ni página). */
export function contarFiltrosActivos(f: FiltrosCatalogo): number {
  return [f.q, f.categoria, f.genero, f.min !== null || f.max !== null, f.disponible, f.favoritos].filter(
    Boolean,
  ).length;
}

/** Texto en el que se busca: nombre, categoría, género y colores. */
function textoBuscable(p: Producto): string {
  return slugify([p.nombre, p.categoriaNombre, p.genero, ...coloresDe(p)].join(' '));
}

/** "Hombre" incluye prendas unisex; "Unisex" solo las unisex. */
export function coincideGenero(p: Producto, genero: GeneroCatalogo): boolean {
  if (!genero) return true;
  const g = slugify(p.genero ?? '');
  return g === genero || (genero !== 'unisex' && g === 'unisex');
}

export function filtrarProductos(
  productos: Producto[],
  f: FiltrosCatalogo,
  favoritos: ReadonlySet<number> = new Set(),
): Producto[] {
  const palabras = slugify(f.q).split('-').filter(Boolean);
  return productos.filter((p) => {
    if (f.categoria && slugify(p.categoriaNombre ?? '') !== f.categoria) return false;
    if (!coincideGenero(p, f.genero)) return false;
    if (f.disponible && !estaDisponible(p)) return false;
    if (f.favoritos && (p.id === undefined || !favoritos.has(p.id))) return false;
    const precio = precioDesde(p);
    if (f.min !== null && precio < f.min) return false;
    if (f.max !== null && precio > f.max) return false;
    if (palabras.length) {
      const texto = textoBuscable(p);
      if (!palabras.every((w) => texto.includes(w))) return false;
    }
    return true;
  });
}

export function ordenarProductos(productos: Producto[], orden: OrdenCatalogo): Producto[] {
  const lista = [...productos];
  switch (orden) {
    case 'precio-asc':
      return lista.sort((a, b) => precioDesde(a) - precioDesde(b));
    case 'precio-desc':
      return lista.sort((a, b) => precioDesde(b) - precioDesde(a));
    case 'nombre':
      return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    case 'novedades':
      return lista.sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
    default:
      // Recomendados: primero lo disponible, manteniendo el orden del backend.
      return lista.sort((a, b) => Number(estaDisponible(b)) - Number(estaDisponible(a)));
  }
}

export interface Pagina<T> {
  items: T[];
  pagina: number;
  totalPaginas: number;
  total: number;
}

/** Corta una lista en páginas (pagina es 1-based y se ajusta al rango válido). */
export function paginar<T>(lista: T[], pagina: number, porPagina = PRODUCTOS_POR_PAGINA): Pagina<T> {
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const actual = Math.min(Math.max(1, pagina), totalPaginas);
  const inicio = (actual - 1) * porPagina;
  return { items: lista.slice(inicio, inicio + porPagina), pagina: actual, totalPaginas, total: lista.length };
}
