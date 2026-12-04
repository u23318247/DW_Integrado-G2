import {
  Component,
  OnInit,
  inject,
  signal,
  computed,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { CartService } from '../../services/cart.service';
import { OrderService } from '../../services/order.service';
import { PaymentService, PagoResultado } from '../../services/payment.service';
import { PaymentStatus, PagoResultado as PagoResultadoModel } from '../../models/payment';

@Component({
  selector: 'app-pago-resultado',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './pago-resultado.html',
  styleUrl: './pago-resultado.scss',
})
export class PagoResultadoComponent implements OnInit {
  protected readonly route = inject(ActivatedRoute);
  protected readonly router = inject(Router);
  protected readonly cartService = inject(CartService);
  protected readonly orderService = inject(OrderService);
  protected readonly paymentService = inject(PaymentService);

  // ==================== ESTADO ====================

  /** Resultado del pago (desde query params o sessionStorage) */
  resultado = signal<PagoResultadoModel | null>(null);

  /** Estado de carga */
  loading = signal(true);

  /** Error */
  error = signal<string | null>(null);

  /** Datos del pedido (si se cargó detalle) */
  pedidoDetalle = signal<any>(null);

  // ==================== COMPUTED ====================

  esExitoso = computed(() => this.resultado()?.exito === true);
  estado = computed(() => this.resultado()?.estado || 'ERROR');
  mensaje = computed(() => this.resultado()?.mensaje || 'Procesando...');
  ventaId = computed(() => this.resultado()?.ventaId);
  serieCorrelativo = computed(() => this.resultado()?.serieCorrelativo);
  codigoEntrega = computed(() => this.resultado()?.codigoEntrega);
  monto = computed(() => this.resultado()?.monto);
  metodoPago = computed(() => this.resultado()?.metodoPago);
  fecha = computed(() => this.resultado()?.fecha);
  comprobanteUrl = computed(() => this.resultado()?.comprobanteUrl);

  // ==================== CICLO DE VIDA ====================

  ngOnInit(): void {
    this.procesarResultado();
  }

  // ==================== PROCESAMIENTO ====================

  private procesarResultado(): void {
    // 1. Intentar leer de query params (callback directo de PayU)
    this.route.queryParams.subscribe((params) => {
      if (params['transactionState'] && params['referenceCode']) {
        // Callback directo de PayU
        this.procesarCallbackPayU(params);
      } else if (params['estado']) {
        // Redirección desde Thymeleaf o nuestro flujo Yape
        this.procesarRedirectParams(params);
      } else {
        // 2. Fallback: leer de sessionStorage (nuestro flujo Yape/Plin)
        this.leerDeSessionStorage();
      }
    });
  }

  /** Procesa callback directo de PayU (query params) */
  private procesarCallbackPayU(params: any): void {
    const pagoResultado = this.paymentService.procesarCallbackPayU(params);
    this.resultado.set(pagoResultado);

    if (pagoResultado.exito && pagoResultado.ventaId) {
      this.cargarDetallePedido(pagoResultado.ventaId);
    }

    this.loading.set(false);
  }

  /** Procesa parámetros de redirección simple */
  private procesarRedirectParams(params: any): void {
    const estadoMap: Record<string, PaymentStatus> = {
      EXITOSO: 'APROBADO',
      RECHAZADO: 'RECHAZADO',
      ERROR: 'ERROR',
      PENDIENTE: 'PENDIENTE',
    };

    const estado = estadoMap[params['estado']] || 'ERROR';
    const exito = estado === 'APROBADO';

    const resultado: PagoResultadoModel = {
      exito,
      estado,
      mensaje: params['mensaje'] || this.getMensajePorEstado(estado),
      ventaId: params['ventaId'] ? parseInt(params['ventaId'], 10) : undefined,
      serieCorrelativo: params['serie'],
      codigoEntrega: params['codigoEntrega'],
      monto: params['monto'] ? parseFloat(params['monto']) : undefined,
      metodoPago: params['metodo'] as any,
      fecha: new Date().toISOString(),
      comprobanteUrl: params['ventaId'] ? `/comprobante/${params['ventaId']}` : undefined,
    };

    this.resultado.set(resultado);

    if (exito && resultado.ventaId) {
      this.cargarDetallePedido(resultado.ventaId);
    }

    this.loading.set(false);
  }

  /** Lee resultado guardado en sessionStorage (flujo Yape/Plin) */
  private leerDeSessionStorage(): void {
    const stored = sessionStorage.getItem('pagoResultado');
    if (stored) {
      try {
        const resultado = JSON.parse(stored) as PagoResultadoModel;
        this.resultado.set(resultado);

        if (resultado.exito && resultado.ventaId) {
          this.cargarDetallePedido(resultado.ventaId);
        }

        // Limpiar después de leer
        sessionStorage.removeItem('pagoResultado');
      } catch (e) {
        console.error('Error parseando pagoResultado:', e);
        this.error.set('Error al leer resultado del pago');
      }
    } else {
      // No hay datos - posible acceso directo a la página
      this.error.set('No se encontró información del pago');
    }
    this.loading.set(false);
  }

  /** Carga el detalle del pedido desde la API */
  private cargarDetallePedido(ventaId: number): void {
    // Nota: El backend actual tiene /api/pedidos/{id} pero usa ID de pedido, no venta
    // Podríamos necesitar un endpoint /api/comprobantes/{ventaId} o buscar por ventaId
    this.orderService.getComprobante(ventaId).subscribe({
      next: (comprobante) => {
        this.pedidoDetalle.set(comprobante);
      },
      error: (err) => {
        console.warn('No se pudo cargar detalle del comprobante:', err);
      },
    });
  }

  private getMensajePorEstado(estado: PaymentStatus): string {
    const mensajes: Record<PaymentStatus, string> = {
      APROBADO: '¡Pago aprobado! Tu pedido ha sido confirmado.',
      RECHAZADO: 'El pago fue rechazado. Por favor, inténtalo de nuevo.',
      PENDIENTE: 'El pago está pendiente de confirmación.',
      EXPIRADO: 'El tiempo de pago expiró.',
      ERROR: 'Ocurrió un error procesando el pago.',
    };
    return mensajes[estado];
  }

  // ==================== ACCIONES ====================

  /** Navega al comprobante */
  verComprobante(): void {
    if (this.comprobanteUrl()) {
      window.open(this.comprobanteUrl()!, '_blank');
    } else if (this.ventaId()) {
      this.router.navigate(['/comprobante', this.ventaId()]);
    }
  }

  /** Descarga comprobante en PDF */
  descargarComprobante(): void {
    if (this.ventaId()) {
      this.orderService.descargarComprobantePdf(this.ventaId()!).subscribe({
        next: (blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `comprobante-${this.serieCorrelativo() || this.ventaId()}.pdf`;
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: (err) => {
          console.error('Error descargando PDF:', err);
          this.verComprobante(); // Fallback a vista HTML
        },
      });
    }
  }

  /** Continúa comprando */
  continuarComprando(): void {
    this.router.navigate(['/']);
  }

  /** Va a mis pedidos */
  verMisPedidos(): void {
    this.router.navigate(['/mis-pedidos']);
  }

  /** Reintenta el pago (vuelve al checkout) */
  reintentarPago(): void {
    this.router.navigate(['/pago']);
  }

  // ==================== HELPERS ====================

  getEstadoIcon(): string {
    const icons: Record<PaymentStatus, string> = {
      APROBADO: 'bi-check-circle-fill text-success',
      RECHAZADO: 'bi-x-circle-fill text-danger',
      PENDIENTE: 'bi-hourglass-split text-warning',
      EXPIRADO: 'bi-clock-history text-warning',
      ERROR: 'bi-exclamation-triangle-fill text-danger',
    };
    return icons[this.estado()] || 'bi-question-circle';
  }

  getEstadoBadgeClass(): string {
    const classes: Record<PaymentStatus, string> = {
      APROBADO: 'badge-success',
      RECHAZADO: 'badge-danger',
      PENDIENTE: 'badge-warning',
      EXPIRADO: 'badge-warning',
      ERROR: 'badge-danger',
    };
    return classes[this.estado()] || 'badge-secondary';
  }

  getMetodoPagoIcon(): string {
    const icons: Record<string, string> = {
      TARJETA_CREDITO: 'bi-credit-card-fill',
      TARJETA_DEBITO: 'bi-credit-card-2-front-fill',
      YAPE: 'bi-phone-fill',
      PLIN: 'bi-phone-fill',
      EFECTIVO: 'bi-cash-stack',
      PAYPAL: 'bi-paypal',
    };
    return icons[this.metodoPago() || ''] || 'bi-credit-card';
  }

  formatearFecha(fechaISO?: string): string {
    if (!fechaISO) return '';
    return new Date(fechaISO).toLocaleDateString('es-PE', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  formatearMonto(monto?: number): string {
    if (monto === undefined) return '';
    return `S/ ${monto.toFixed(2)}`;
  }
}