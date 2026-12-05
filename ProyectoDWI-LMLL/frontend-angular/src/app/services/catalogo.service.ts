import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, finalize, map, of, shareReplay, tap, throwError } from 'rxjs';
import { NuevaResena, Producto, Resena, ResumenResenas } from '../models';
import { ConfigService } from './config.service';

interface RecomendacionResponse {
  productoBase: string;
  outfitSugerido: Producto[];
}

/**
 * Lectura del catálogo público (tienda). Único punto de acceso a:
 *   GET  /api/productos            → todos los productos con variantes (se cachea)
 *   GET  /api/productos/{id}
 *   GET  /api/productos?texto=     → búsqueda (buscador del header)
 *   GET  /api/recomendaciones/producto/{id}
 *   GET  /api/resenas/producto/{id} · POST /api/resenas
 * Las categorías están en CategoriaService. El CRUD de administración está en ProductoService.
 */
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private readonly _productos = signal<Producto[]>([]);
  private readonly _cargando = signal(false);
  private readonly _error = signal<string | null>(null);
  private peticion$?: Observable<Producto[]>;

  /** Catálogo completo (vacío hasta llamar a `cargarProductos()`). */
  readonly productos = this._productos.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();
  readonly cargado = computed(() => this._productos().length > 0);

  /**
   * Carga el catálogo una sola vez y lo comparte entre páginas.
   * `forzar = true` vuelve a pedirlo (p. ej. botón "Reintentar").
   */
  cargarProductos(forzar = false): Observable<Producto[]> {
    if (!forzar && this._productos().length) return of(this._productos());
    if (!forzar && this.peticion$) return this.peticion$;

    this._cargando.set(true);
    this._error.set(null);
    this.peticion$ = this.http.get<Producto[]>(this.config.apiUrl('/productos')).pipe(
      map((lista) => (lista ?? []).map(normalizarProducto)),
      tap((lista) => this._productos.set(lista)),
      catchError((err) => {
        this._error.set('No pudimos cargar el catálogo. Revisa tu conexión e inténtalo de nuevo.');
        this.peticion$ = undefined;
        return throwError(() => err);
      }),
      finalize(() => this._cargando.set(false)),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.peticion$;
  }

  /** Producto por ID (usa la caché si el catálogo ya se cargó). */
  obtenerProducto(id: number): Observable<Producto> {
    const enCache = this._productos().find((p) => p.id === id);
    if (enCache) return of(enCache);
    return this.http.get<Producto>(this.config.apiUrl(`/productos/${id}`)).pipe(map(normalizarProducto));
  }

  /** Búsqueda por texto en el backend (máx. `limite` resultados). */
  buscar(texto: string, limite = 6): Observable<Producto[]> {
    const params = new HttpParams().set('texto', texto.trim());
    return this.http.get<Producto[]>(this.config.apiUrl('/productos'), { params }).pipe(
      map((lista) => (lista ?? []).slice(0, limite).map(normalizarProducto)),
      catchError(() => of([])),
    );
  }

  /** "Completa tu look": hasta 4 productos de otras categorías compatibles. */
  recomendaciones(id: number): Observable<Producto[]> {
    return this.http.get<RecomendacionResponse>(this.config.apiUrl(`/recomendaciones/producto/${id}`)).pipe(
      map((res) => (res?.outfitSugerido ?? []).map(normalizarProducto)),
      catchError(() => of([])),
    );
  }

  resenas(productoId: number): Observable<ResumenResenas> {
    return this.http
      .get<ResumenResenas>(this.config.apiUrl(`/resenas/producto/${productoId}`))
      .pipe(catchError(() => of({ productoId, total: 0, promedio: 0, resenas: [] })));
  }

  crearResena(resena: NuevaResena): Observable<Resena> {
    return this.http.post<Resena>(this.config.apiUrl('/resenas'), resena);
  }
}

/** Convierte BigDecimal (que puede llegar como string) a number y asegura arreglos. */
function normalizarProducto(p: Producto): Producto {
  return {
    ...p,
    precioBase: Number(p.precioBase),
    tallas: p.tallas ?? [],
    colores: p.colores ?? [],
    variantes: (p.variantes ?? []).map((v) => ({
      ...v,
      stock: Number(v.stock ?? 0),
      precioBase: Number(v.precioBase),
      precioAdicional: Number(v.precioAdicional ?? 0),
      precioTotal: Number(v.precioTotal ?? v.precioBase),
    })),
  };
}
