import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import {
  Pedido,
  ReclamacionConstancia,
  ReclamacionEstado,
  ReclamacionRequest,
  Seguimiento,
} from '../models/payment';

export type { Pedido };

/**
 * Pedidos del cliente, comprobantes, seguimiento público y libro de reclamaciones
 * (docs/API.md → secciones 7 y 8). El usuario sale del token: no se envía usuarioId.
 */
@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);

  /** `GET /api/mis-pedidos` (del más reciente al más antiguo). */
  misPedidos(): Observable<Pedido[]> {
    return this.http.get<Pedido[]>('/api/mis-pedidos');
  }

  /** `GET /api/mis-pedidos/{id}` (404 si no existe o es de otro usuario). */
  miPedido(id: number): Observable<Pedido> {
    return this.http.get<Pedido>(`/api/mis-pedidos/${id}`);
  }

  /** `POST /api/mis-pedidos/{id}/confirmar-recepcion`: ENVIADO → ENTREGADO. */
  confirmarRecepcion(id: number): Observable<Pedido> {
    return this.http.post<Pedido>(`/api/mis-pedidos/${id}/confirmar-recepcion`, null);
  }

  /** `GET /api/comprobantes/{ventaId}/pdf` como Blob (necesita el token, por eso no se usa un <a href>). */
  descargarComprobantePdf(ventaId: number): Observable<{ blob: Blob; nombre: string }> {
    return this.http
      .get(`/api/comprobantes/${ventaId}/pdf`, { responseType: 'blob', observe: 'response' })
      .pipe(map((res: HttpResponse<Blob>) => ({ blob: res.body ?? new Blob(), nombre: nombreArchivo(res, ventaId) })));
  }

  /** Descarga el PDF del comprobante en el navegador. */
  guardarPdf(blob: Blob, nombre: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /** `GET /api/seguimiento/{codigo}` (público, sin datos sensibles). */
  seguimiento(codigo: string): Observable<Seguimiento> {
    return this.http.get<Seguimiento>(`/api/seguimiento/${encodeURIComponent(codigo)}`);
  }

  /** `POST /api/reclamaciones` (libro de reclamaciones, público). */
  registrarReclamacion(req: ReclamacionRequest): Observable<ReclamacionConstancia> {
    return this.http.post<ReclamacionConstancia>('/api/reclamaciones', req);
  }

  /** `GET /api/reclamaciones/{codigo}`. */
  consultarReclamacion(codigo: string): Observable<ReclamacionEstado> {
    return this.http.get<ReclamacionEstado>(`/api/reclamaciones/${encodeURIComponent(codigo)}`);
  }
}

/** Nombre del archivo de `Content-Disposition` o uno por defecto. */
function nombreArchivo(res: HttpResponse<Blob>, ventaId: number): string {
  const disposicion = res.headers.get('Content-Disposition') ?? '';
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposicion);
  return m ? decodeURIComponent(m[1]) : `Comprobante_LMLL_${ventaId}.pdf`;
}
