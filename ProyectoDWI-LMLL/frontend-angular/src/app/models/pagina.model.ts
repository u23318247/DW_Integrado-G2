/**
 * Página de resultados del backend (`PaginaDTO<T>`, ver docs/API.md → "Modelos comunes").
 * `pagina` empieza en 0; `tamanio` máximo 100.
 */
export interface PaginaDTO<T> {
  contenido: T[];
  pagina: number;
  tamanio: number;
  totalElementos: number;
  totalPaginas: number;
  primera: boolean;
  ultima: boolean;
}

/** Página vacía (estado inicial de las tablas). */
export function paginaVacia<T>(tamanio = 20): PaginaDTO<T> {
  return { contenido: [], pagina: 0, tamanio, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true };
}
