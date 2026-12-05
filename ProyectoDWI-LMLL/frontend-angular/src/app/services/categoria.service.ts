import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap, catchError, of, shareReplay } from 'rxjs';
import { Categoria } from '../models';
import { ConfigService } from './config.service';
import { slugify } from '../shared/utils';

export interface CategoriaItem extends Categoria {
  /** Slug para URLs: "Joyería y Pines" → "joyeria-y-pines". */
  slug: string;
}

/** Categorías de la tienda (`GET /api/categorias`), cacheadas y con slug para la URL. */
@Injectable({ providedIn: 'root' })
export class CategoriaService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private readonly _categorias = signal<CategoriaItem[]>([]);
  private readonly _cargando = signal<boolean>(false);
  private readonly _error = signal<string | null>(null);
  private peticion$?: Observable<CategoriaItem[]>;

  readonly categorias = this._categorias.asReadonly();
  readonly cargando = this._cargando.asReadonly();
  readonly error = this._error.asReadonly();

  readonly mapaPorSlug = computed(() => new Map(this._categorias().map((c) => [c.slug, c])));

  /** Carga las categorías una sola vez (las siguientes llamadas reutilizan la respuesta). */
  cargarCategorias(): Observable<CategoriaItem[]> {
    if (this._categorias().length) return of(this._categorias());
    if (this.peticion$) return this.peticion$;

    this._cargando.set(true);
    this._error.set(null);
    this.peticion$ = this.http.get<Categoria[]>(this.config.apiUrl('/categorias')).pipe(
      map((items) => (items ?? []).map((item) => ({ ...item, slug: slugify(item.nombre) }))),
      tap((normalizadas) => {
        this._categorias.set(normalizadas);
        this._cargando.set(false);
      }),
      catchError(() => {
        this._error.set('No se pudieron cargar las categorías.');
        this._cargando.set(false);
        this.peticion$ = undefined;
        return of([]);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.peticion$;
  }

  buscarPorSlug(slug: string): CategoriaItem | undefined {
    return this.mapaPorSlug().get(slugify(slug));
  }
}
