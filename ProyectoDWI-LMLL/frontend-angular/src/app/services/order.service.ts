import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import {
  PedidoResumen,
  PedidoDetalle,
  PedidoItem,
  ComprobanteInfo,
  OrderStatus,
  PaymentMethod,
} from '../models/payment';

// Re-export types for consumers
export type { PedidoResumen, PedidoDetalle, OrderStatus };

export interface PedidosResponse {
  content: PedidoResumen[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

@Injectable({ providedIn: 'root' })
export class OrderService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly apiBase = environment.apiBaseUrl;

  /** Obtiene la lista de pedidos del usuario autenticado */
  getMisPedidos(page: number = 0, size: number = 10): Observable<PedidosResponse> {
    const usuario = this.authService.currentUser();
    if (!usuario) {
      throw new Error('Usuario no autenticado');
    }

    // El backend espera usuarioId; si no hay id en UsuarioInfo, usamos el email como fallback
    // o lanzamos error si es requerido estrictamente
    const usuarioId = usuario.id?.toString() || usuario.email;
    if (!usuarioId) {
      throw new Error('No se pudo identificar al usuario');
    }

    const params = new HttpParams()
      .set('usuarioId', usuarioId)
      .set('page', page.toString())
      .set('size', size.toString())
      .set('sort', 'fechaCreacion,desc');

    return this.http.get<PedidosResponse>(`${this.apiBase}/pedidos`, { params });
  }

  /** Obtiene el detalle completo de un pedido */
  getPedidoDetalle(id: number): Observable<PedidoDetalle> {
    return this.http.get<PedidoDetalle>(`${this.apiBase}/pedidos/${id}`);
  }

  /** Obtiene la información del comprobante de una venta */
  getComprobante(ventaId: number): Observable<ComprobanteInfo> {
    return this.http.get<ComprobanteInfo>(`${this.apiBase}/comprobantes/${ventaId}`);
  }

  /** Descarga el comprobante en PDF (si el backend lo soporta) */
  descargarComprobantePdf(ventaId: number): Observable<Blob> {
    return this.http.get(`${this.apiBase}/comprobantes/${ventaId}/pdf`, {
      responseType: 'blob',
    });
  }

  /** Verifica si un pedido está en estado pagado */
  estaPagado(pedido: PedidoResumen | PedidoDetalle): boolean {
    return pedido.estado === 'PAGADO' || pedido.estado === 'ENVIADO' || pedido.estado === 'ENTREGADO';
  }

  /** Verifica si un pedido puede ser cancelado (solo PENDIENTE) */
  puedeCancelar(pedido: PedidoResumen | PedidoDetalle): boolean {
    return pedido.estado === 'PENDIENTE';
  }

  /** Obtiene el label localizado del estado */
  getEstadoLabel(estado: OrderStatus): string {
    const labels: Record<OrderStatus, string> = {
      PENDIENTE: 'Pendiente de pago',
      PAGADO: 'Pagado',
      ENVIADO: 'Enviado',
      ENTREGADO: 'Entregado',
      CANCELADO: 'Cancelado',
    };
    return labels[estado] || estado;
  }

  /** Obtiene la clase CSS para el badge del estado */
  getEstadoBadgeClass(estado: OrderStatus): string {
    const classes: Record<OrderStatus, string> = {
      PENDIENTE: 'badge-warning',
      PAGADO: 'badge-success',
      ENVIADO: 'badge-info',
      ENTREGADO: 'badge-primary',
      CANCELADO: 'badge-danger',
    };
    return classes[estado] || 'badge-secondary';
  }

  /** Obtiene el label del método de pago */
  getMetodoPagoLabel(metodo: PaymentMethod): string {
    const labels: Record<PaymentMethod, string> = {
      TARJETA_CREDITO: 'Tarjeta de Crédito',
      TARJETA_DEBITO: 'Tarjeta de Débito',
      YAPE: 'Yape',
      PLIN: 'Plin',
      EFECTIVO: 'Efectivo / Contraentrega',
      PAYPAL: 'PayPal',
    };
    return labels[metodo] || metodo;
  }

  /** Formatea fecha ISO a string legible */
  formatearFecha(fechaISO: string): string {
    const fecha = new Date(fechaISO);
    return fecha.toLocaleDateString('es-PE', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /** Formatea solo fecha (sin hora) */
  formatearFechaCorta(fechaISO: string): string {
    const fecha = new Date(fechaISO);
    return fecha.toLocaleDateString('es-PE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  /** Calcula el total de items en un pedido */
  calcularTotalItems(pedido: PedidoDetalle): number {
    return pedido.items.reduce((sum, item) => sum + item.cantidad, 0);
  }

  /** Obtiene la primera imagen de un pedido para thumbnail */
  getPrimeraImagen(pedido: PedidoDetalle): string | undefined {
    return pedido.items[0]?.imagen;
  }
}