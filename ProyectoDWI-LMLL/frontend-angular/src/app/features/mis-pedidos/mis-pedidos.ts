import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, Router } from '@angular/router';
import { Subject, takeUntil, switchMap, catchError, of } from 'rxjs';

import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { OrderService, PedidosResponse, PedidoResumen, PedidoDetalle, OrderStatus } from '../../services/order.service';

@Component({
  selector: 'app-mis-pedidos',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './mis-pedidos.html',
  styleUrl: './mis-pedidos.scss',
})
export class MisPedidosComponent implements OnInit, OnDestroy {
  protected readonly authService = inject(AuthService);
  protected readonly orderService = inject(OrderService);
  protected readonly cartService = inject(CartService);
  protected readonly router = inject(Router);
  private readonly destroy$ = new Subject<void>();

  // ==================== ESTADO ====================

  /** Lista de pedidos */
  pedidos = signal<PedidoResumen[]>([]);

  /** Paginación */
  currentPage = signal(0);
  pageSize = signal(10);
  totalElements = signal(0);
  totalPages = signal(0);

  /** Estados */
  loading = signal(false);
  error = signal<string | null>(null);

  /** Pedido seleccionado para modal detalle */
  selectedPedido = signal<PedidoDetalle | null>(null);
  showDetalleModal = signal(false);
  loadingDetalle = signal(false);

  // ==================== COMPUTED ====================

  isLoggedIn = computed(() => this.authService.isLoggedIn());
  user = this.authService.currentUser;

  hasPedidos = computed(() => this.pedidos().length > 0);
  hasMorePages = computed(() => this.currentPage() < this.totalPages() - 1);

  // ==================== CICLO DE VIDA ====================

  ngOnInit(): void {
    this.cargarPedidos();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ==================== CARGA DE DATOS ====================

  cargarPedidos(append: boolean = false): void {
    if (this.loading()) return;

    this.loading.set(true);
    this.error.set(null);

    const page = append ? this.currentPage() + 1 : 0;

    this.orderService.getMisPedidos(page, this.pageSize())
      .pipe(
        takeUntil(this.destroy$),
        catchError((err) => {
          console.error('Error cargando pedidos:', err);
          this.error.set(this.getErrorMessage(err));
          return of({ content: [], totalElements: 0, totalPages: 0, currentPage: 0, pageSize: this.pageSize() } as PedidosResponse);
        })
      )
      .subscribe((response) => {
        if (append) {
          this.pedidos.update((current) => [...current, ...response.content]);
        } else {
          this.pedidos.set(response.content);
        }
        this.totalElements.set(response.totalElements);
        this.totalPages.set(response.totalPages);
        this.currentPage.set(response.currentPage);
        this.loading.set(false);
      });
  }

  cargarMas(): void {
    if (this.hasMorePages() && !this.loading()) {
      this.cargarPedidos(true);
    }
  }

  private getErrorMessage(err: any): string {
    if (err?.status === 401) return 'Tu sesión ha expirado. Inicia sesión nuevamente.';
    if (err?.status === 403) return 'No tienes permisos para ver esta información.';
    if (err?.status === 0) return 'Error de conexión. Verifica tu internet.';
    return 'Error al cargar tus pedidos. Inténtalo de nuevo.';
  }

  // ==================== ACCIONES ====================

  /** Abre modal de detalle del pedido */
  verDetalle(pedido: PedidoResumen): void {
    this.loadingDetalle.set(true);
    this.orderService.getPedidoDetalle(pedido.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (detalle) => {
          this.selectedPedido.set(detalle);
          this.showDetalleModal.set(true);
          this.loadingDetalle.set(false);
        },
        error: (err) => {
          console.error('Error cargando detalle:', err);
          this.loadingDetalle.set(false);
          // Fallback: usar datos del resumen
          this.selectedPedido.set({
            ...pedido,
            items: [],
            direccionEnvio: '',
            telefonoContacto: '',
            historialEstados: [],
          } as PedidoDetalle);
          this.showDetalleModal.set(true);
        },
      });
  }

  cerrarDetalle(): void {
    this.showDetalleModal.set(false);
    this.selectedPedido.set(null);
  }

  /** Navega al comprobante */
  verComprobante(ventaId: number): void {
    window.open(`/comprobante/${ventaId}`, '_blank');
  }

  /** Descarga comprobante PDF */
  descargarComprobante(ventaId: number): void {
    this.orderService.descargarComprobantePdf(ventaId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `comprobante-${ventaId}.pdf`;
        a.click();
        window.URL.revokeObjectURL(url);
      },
      error: () => this.verComprobante(ventaId),
    });
  }

  /** Reordena productos de un pedido (agrega al carrito) - versión para PedidoDetalle */
  reordenar(pedido: PedidoDetalle): void {
    if (pedido.items?.length) {
      this.cartService.agregarDesdePedido(pedido.items);
    }
  }

  /** Reordena productos de un pedido (agrega al carrito) - versión para PedidoResumen (fetch detail first) */
  reordenarPedido(pedido: PedidoResumen): void {
    this.loadingDetalle.set(true);
    this.orderService.getPedidoDetalle(pedido.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (detalle) => {
          this.reordenar(detalle);
          this.loadingDetalle.set(false);
        },
        error: (err) => {
          console.error('Error cargando detalle para reordenar:', err);
          this.loadingDetalle.set(false);
        },
      });
  }

  /** Cancela un pedido (solo si está PENDIENTE) */
  cancelarPedido(pedido: PedidoResumen): void {
    if (!confirm('¿Estás seguro de cancelar este pedido?')) return;
    // TODO: Implementar endpoint de cancelación
    console.log('Cancelar pedido:', pedido.id);
  }

  /** Rastrea envío */
  rastrearEnvio(pedido: PedidoResumen): void {
    this.router.navigate(['/seguimiento', pedido.id]);
  }

  // ==================== HELPERS TEMPLATE ====================

  getEstadoBadgeClass(estado: OrderStatus): string {
    return this.orderService.getEstadoBadgeClass(estado);
  }

  getEstadoLabel(estado: OrderStatus): string {
    return this.orderService.getEstadoLabel(estado);
  }

  getMetodoPagoLabel(metodo: string): string {
    return this.orderService.getMetodoPagoLabel(metodo as any);
  }

  formatearFecha(fechaISO: string): string {
    return this.orderService.formatearFecha(fechaISO);
  }

  formatearFechaCorta(fechaISO: string): string {
    return this.orderService.formatearFechaCorta(fechaISO);
  }

  formatearMonto(monto: number): string {
    return `S/ ${monto.toFixed(2)}`;
  }

  getPrimeraImagen(pedido: PedidoResumen): string {
    return pedido.primeraImagen || 'assets/images/placeholder-product.svg';
  }

  puedeCancelar(pedido: PedidoResumen): boolean {
    return this.orderService.puedeCancelar(pedido);
  }

  estaPagado(pedido: PedidoResumen): boolean {
    return this.orderService.estaPagado(pedido);
  }

  trackByPedidoId(index: number, pedido: PedidoResumen): number {
    return pedido.id;
  }
}