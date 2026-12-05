import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Producto } from '../models/producto.model';
import { PaginaDTO } from '../models/pagina.model';
import { InventarioItem, NuevaVariante } from '../models/admin.model';
import { ConfigService } from './config.service';

/** Orden del catálogo aceptado por el backend (`orden`). */
export type OrdenProductos = 'relevancia' | 'precio_asc' | 'precio_desc' | 'nombre_asc' | 'nombre_desc' | 'nuevos';

/** Filtros de `GET /api/productos/paginado` (ver docs/API.md → "Catálogo"). */
export interface FiltroProductos {
  /** Página 0-based (como el backend). */
  pagina?: number;
  /** Tamaño de página (1 a 100). */
  tamanio?: number;
  categoriaId?: number | null;
  genero?: 'Hombre' | 'Mujer' | 'Unisex' | '';
  texto?: string;
  orden?: OrdenProductos;
  /** true = oculta productos no disponibles o sin stock. */
  soloDisponibles?: boolean;
  /** true = solo activos · false = solo desactivados · null/undefined = todos. */
  disponibilidad?: boolean | null;
}

/** Cuerpo de `POST /api/productos` y `PUT /api/productos/{id}`. */
export interface ProductoRequest {
  nombre: string;
  genero: 'Hombre' | 'Mujer' | 'Unisex';
  precioBase: number;
  disponibilidad: boolean;
  categoriaId: number;
  /** Opcional: vacío → `/img/logo.png`. */
  imagenUrl?: string;
}

/**
 * CRUD de productos para el PANEL DE ADMINISTRACIÓN.
 * Para la tienda (listado, detalle, búsqueda) usar CatalogoService.
 */
@Injectable({ providedIn: 'root' })
export class ProductoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly apiUrl = this.config.apiUrl('/productos');

  /** Listado paginado (`PaginaDTO`): `page`/`size` + filtros del catálogo. */
  listarPaginado(filtro: FiltroProductos = {}): Observable<PaginaDTO<Producto>> {
    let params = new HttpParams()
      .set('page', String(Math.max(filtro.pagina ?? 0, 0)))
      .set('size', String(Math.min(Math.max(filtro.tamanio ?? 20, 1), 100)));
    if (filtro.categoriaId) params = params.set('categoriaId', String(filtro.categoriaId));
    if (filtro.genero) params = params.set('genero', filtro.genero);
    if (filtro.texto?.trim()) params = params.set('texto', filtro.texto.trim());
    if (filtro.orden && filtro.orden !== 'relevancia') params = params.set('orden', filtro.orden);
    if (filtro.soloDisponibles) params = params.set('soloDisponibles', 'true');
    if (filtro.disponibilidad !== null && filtro.disponibilidad !== undefined) {
      params = params.set('disponibilidad', String(filtro.disponibilidad));
    }
    return this.http.get<PaginaDTO<Producto>>(`${this.apiUrl}/paginado`, { params });
  }

  /** Producto con sus variantes. */
  obtener(id: number): Observable<Producto> {
    return this.http.get<Producto>(`${this.apiUrl}/${id}`);
  }

  crearProducto(producto: ProductoRequest): Observable<Producto> {
    return this.http.post<Producto>(this.apiUrl, producto);
  }

  /** No modifica las variantes. */
  actualizarProducto(id: number, producto: ProductoRequest): Observable<Producto> {
    return this.http.put<Producto>(`${this.apiUrl}/${id}`, producto);
  }

  actualizarDisponibilidad(id: number, disponibilidad: boolean): Observable<Producto> {
    return this.http.patch<Producto>(`${this.apiUrl}/${id}/disponibilidad`, { disponibilidad });
  }

  /** Agrega una variante (talla/color/stock). Responde con la variante vista desde inventario. */
  agregarVariante(id: number, variante: NuevaVariante): Observable<InventarioItem> {
    return this.http.post<InventarioItem>(`${this.apiUrl}/${id}/variantes`, variante);
  }

  /** Solo ADMIN. Borra también sus variantes. */
  eliminarProducto(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
