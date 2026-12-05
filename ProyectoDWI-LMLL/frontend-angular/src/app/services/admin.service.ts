import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ConfigService } from './config.service';
import { PaginaDTO } from '../models/pagina.model';
import {
  DashboardDTO,
  EstadoPedido,
  EstadoReclamacion,
  FiltroPedidos,
  IngresosDTO,
  InventarioItem,
  PedidoAdmin,
  Reclamacion,
} from '../models/admin.model';

/**
 * Llamadas del PANEL DE ADMINISTRACIÓN (`/api/admin/**` y comprobantes).
 * Los permisos por rol los decide el backend (403); la SPA solo oculta lo que el rol no puede usar
 * (ver features/admin/permisos.ts). El CRUD de productos está en ProductoService.
 */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);

  private url(ruta: string): string {
    return this.config.apiUrl(ruta);
  }

  // ---------- Dashboard e ingresos ----------

  /** ADMIN, VENDEDOR. */
  dashboard(umbralStock?: number): Observable<DashboardDTO> {
    let params = new HttpParams();
    if (umbralStock !== undefined) params = params.set('umbralStock', String(umbralStock));
    return this.http.get<DashboardDTO>(this.url('/admin/dashboard'), { params });
  }

  /** Solo ADMIN. Sin `mes`: 12 meses del año; con `mes` (1–12): un punto por día. */
  ingresos(anio: number, mes?: number | null): Observable<IngresosDTO> {
    let params = new HttpParams().set('anio', String(anio));
    if (mes) params = params.set('mes', String(mes));
    return this.http.get<IngresosDTO>(this.url('/admin/ingresos'), { params });
  }

  // ---------- Pedidos ----------

  /** ADMIN, VENDEDOR, ALMACENERO, REPARTIDOR. */
  pedidos(filtro: FiltroPedidos = {}): Observable<PaginaDTO<PedidoAdmin>> {
    let params = new HttpParams()
      .set('page', String(Math.max(filtro.pagina ?? 0, 0)))
      .set('size', String(Math.min(Math.max(filtro.tamanio ?? 20, 1), 100)));
    if (filtro.estado) params = params.set('estado', filtro.estado);
    if (filtro.q?.trim()) params = params.set('q', filtro.q.trim());
    if (filtro.desde) params = params.set('desde', filtro.desde);
    if (filtro.hasta) params = params.set('hasta', filtro.hasta);
    return this.http.get<PaginaDTO<PedidoAdmin>>(this.url('/admin/pedidos'), { params });
  }

  pedido(id: number): Observable<PedidoAdmin> {
    return this.http.get<PedidoAdmin>(this.url(`/admin/pedidos/${id}`));
  }

  /** ADMIN (todo), VENDEDOR (menos ENTREGADO), REPARTIDOR (solo ENVIADO). */
  cambiarEstadoPedido(id: number, estado: EstadoPedido): Observable<PedidoAdmin> {
    return this.http.patch<PedidoAdmin>(this.url(`/admin/pedidos/${id}/estado`), { estado });
  }

  /** ENVIADO → ENTREGADO con el PIN de 4 dígitos que dicta el cliente. */
  entregarConPin(id: number, pin: string): Observable<PedidoAdmin> {
    return this.http.post<PedidoAdmin>(this.url(`/admin/pedidos/${id}/entregar`), { pin });
  }

  /** PDF del comprobante (ADMIN, VENDEDOR). Se pide con el token y se abre como blob. */
  comprobantePdf(ventaId: number): Observable<Blob> {
    const params = new HttpParams().set('descargar', 'false');
    return this.http.get(this.url(`/comprobantes/${ventaId}/pdf`), { params, responseType: 'blob' });
  }

  // ---------- Inventario ----------

  /** ADMIN, VENDEDOR, ALMACENERO. Ordenado de menor a mayor stock. */
  inventario(
    opciones: { umbral?: number; soloCriticos?: boolean; q?: string; productoId?: number } = {},
  ): Observable<InventarioItem[]> {
    let params = new HttpParams();
    if (opciones.umbral !== undefined) params = params.set('umbral', String(opciones.umbral));
    if (opciones.soloCriticos) params = params.set('soloCriticos', 'true');
    if (opciones.q?.trim()) params = params.set('q', opciones.q.trim());
    if (opciones.productoId) params = params.set('productoId', String(opciones.productoId));
    return this.http.get<InventarioItem[]>(this.url('/admin/inventario'), { params });
  }

  /** ADMIN, ALMACENERO. */
  reabastecer(detalleId: number, cantidad: number, proveedor?: string): Observable<InventarioItem> {
    const cuerpo: { cantidad: number; proveedor?: string } = { cantidad };
    if (proveedor?.trim()) cuerpo.proveedor = proveedor.trim();
    return this.http.post<InventarioItem>(this.url(`/admin/inventario/${detalleId}/reabastecer`), cuerpo);
  }

  // ---------- Libro de reclamaciones ----------

  /** ADMIN, VENDEDOR. Más recientes primero. */
  reclamaciones(estado?: EstadoReclamacion | ''): Observable<Reclamacion[]> {
    let params = new HttpParams();
    if (estado) params = params.set('estado', estado);
    return this.http.get<Reclamacion[]>(this.url('/admin/reclamaciones'), { params });
  }

  /** Para `ATENDIDO` la respuesta es obligatoria. */
  responderReclamacion(id: number, estado: EstadoReclamacion, respuestaProveedor: string): Observable<Reclamacion> {
    return this.http.patch<Reclamacion>(this.url(`/admin/reclamaciones/${id}`), { estado, respuestaProveedor });
  }
}
