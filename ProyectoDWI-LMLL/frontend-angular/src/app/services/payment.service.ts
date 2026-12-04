import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, interval, timer, map, switchMap, takeWhile, catchError, of } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CrearIntentoPagoRequest,
  CrearIntentoPagoResponse,
  ConfirmarPagoRequest,
  PagoEstadoResponse,
  PayUConfig,
  YapePlinConfig,
  PagoResultado,
  PayUCallbackParams,
  PaymentStatus,
  PaymentMethod,
} from '../models/payment';

// Re-export types for consumers
export type { PagoResultado, PayUCallbackParams, PaymentStatus, PaymentMethod };

@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly http = inject(HttpClient);
  private readonly apiBase = environment.apiBaseUrl;
  private readonly payuConfig: PayUConfig = environment.payu;
  private readonly yapePlinConfig: YapePlinConfig = environment.yapePlin;

  // ==================== YAPE / PLIN (Mock API) ====================

  /** Crea un intento de pago Yape/Plin - POST /api/pagos/crear-intento */
  crearIntentoYapePlin(monto: number, metodo: 'YAPE' | 'PLIN' = 'YAPE'): Observable<CrearIntentoPagoResponse> {
    const body: CrearIntentoPagoRequest = { metodoPago: metodo, monto };
    return this.http.post<CrearIntentoPagoResponse>(`${this.apiBase}/pagos/crear-intento`, body);
  }

  /** Confirma un pago Yape/Plin - POST /api/pagos/confirmar */
  confirmarYapePlin(codigoOperacion: string): Observable<PagoEstadoResponse> {
    const body: ConfirmarPagoRequest = { codigoOperacion };
    return this.http.post<PagoEstadoResponse>(`${this.apiBase}/pagos/confirmar`, body);
  }

  /** Consulta el estado de un intento de pago - GET /api/pagos/{codigo} */
  consultarEstadoYapePlin(codigoOperacion: string): Observable<PagoEstadoResponse> {
    return this.http.get<PagoEstadoResponse>(`${this.apiBase}/pagos/${codigoOperacion}`);
  }

  /** Polling automático del estado de pago Yape/Plin */
  pollingYapePlin(
    codigoOperacion: string,
    intervalMs: number = this.yapePlinConfig.pollingIntervalMs,
    maxAttempts: number = this.yapePlinConfig.pollingMaxAttempts
  ): Observable<PagoEstadoResponse> {
    return timer(0, intervalMs).pipe(
      switchMap((attempt) => {
        if (attempt >= maxAttempts) {
          throw new Error('Polling timeout: máximo de intentos alcanzado');
        }
        return this.consultarEstadoYapePlin(codigoOperacion);
      }),
      takeWhile((response) => response.estado === 'PENDIENTE', true),
      catchError((error) => {
        console.error('Error en polling Yape/Plin:', error);
        return of({ codigoOperacion, estado: 'ERROR', monto: 0, metodoPago: 'YAPE', fechaCreacion: new Date().toISOString() } as PagoEstadoResponse);
      })
    );
  }

  /** Genera la URL del QR para Yape/Plin */
  generarQrUrl(qrPayload: string): string {
    const params = new HttpParams()
      .set('data', qrPayload)
      .set('size', `${this.yapePlinConfig.qrSize}x${this.yapePlinConfig.qrSize}`)
      .set('format', 'png')
      .set('margin', '10');
    return `${this.yapePlinConfig.qrBaseUrl}?${params.toString()}`;
  }

  // ==================== PAYU (WebCheckout) ====================

  /**
   * Inicia el checkout con PayU.
   * NOTA: El backend actual usa Thymeleaf (/pago/procesar-local) que renderiza el form HTML.
   * Para Angular SPA, necesitamos un endpoint REST que devuelva el HTML del formulario PayU.
   * 
   * Opción A (actual): Redirigir a Thymeleaf /pago/procesar-local con params
   * Opción B (futura): POST /api/checkout/init-payu → devuelve { payuFormHtml, ventaId, ... }
   */
  
  /** Genera los parámetros para el formulario PayU (para uso con Thymeleaf actual) */
  construirParamsPayUThymeleaf(
    clienteData: {
      dni: string;
      nombres: string;
      apellidos: string;
      email: string;
      telefono: string;
      direccion: string;
      distrito: string;
      provincia: string;
      departamento: string;
      tipoComprobante: 'BOLETA' | 'FACTURA';
      ruc?: string;
      razonSocial?: string;
    },
    total: number,
    idempotencyKey: string
  ): Record<string, string> {
    return {
      dni: clienteData.dni,
      nombres: clienteData.nombres,
      apellidos: clienteData.apellidos,
      email: clienteData.email,
      telefono: clienteData.telefono,
      direccion: clienteData.direccion,
      distrito: clienteData.distrito,
      provincia: clienteData.provincia,
      departamento: clienteData.departamento,
      tipoComprobante: clienteData.tipoComprobante,
      ruc: clienteData.ruc || '',
      razonSocial: clienteData.razonSocial || '',
      total: total.toFixed(2),
      idempotencyKey,
    };
  }

  /** Redirige al usuario a PayU vía formulario auto-submit (usando Thymeleaf actual) */
  redirectToPayUThymeleaf(params: Record<string, string>): void {
    // Construye el formulario HTML y hace submit automático
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = '/pago/procesar-local'; // Endpoint Thymeleaf actual
    form.style.display = 'none';

    Object.entries(params).forEach(([key, value]) => {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
  }

  /** Procesa los parámetros de callback de PayU (query params en /pago-resultado) */
  procesarCallbackPayU(params: PayUCallbackParams): PagoResultado {
    const { transactionState, referenceCode, message, lapPaymentMethod } = params;

    const estadoMap: Record<string, PaymentStatus> = {
      '4': 'APROBADO',
      '6': 'RECHAZADO',
      '7': 'PENDIENTE',
      '104': 'ERROR',
    };

    const estado = estadoMap[transactionState] || 'ERROR';
    const exito = estado === 'APROBADO';

    // Extraer ventaId del referenceCode "LMLL-VENTA-{id}"
    const ventaIdMatch = referenceCode.match(/LMLL-VENTA-(\d+)/);
    const ventaId = ventaIdMatch ? parseInt(ventaIdMatch[1], 10) : undefined;

    // Mapear método de pago de PayU a nuestro enum
    let metodoPago: PaymentMethod = 'TARJETA_CREDITO';
    if (lapPaymentMethod) {
      const method = lapPaymentMethod.toUpperCase();
      if (method.includes('YAPE')) metodoPago = 'YAPE';
      else if (method.includes('PLIN')) metodoPago = 'PLIN';
      else if (method.includes('PAYPAL')) metodoPago = 'PAYPAL';
      else if (method.includes('VISA') || method.includes('MASTERCARD') || method.includes('AMEX')) {
        metodoPago = 'TARJETA_CREDITO';
      } else if (method.includes('EFECTIVO') || method.includes('PAGOEFFECTIVO')) {
        metodoPago = 'EFECTIVO';
      }
    }

    const mensajes: Record<PaymentStatus, string> = {
      APROBADO: '¡Pago aprobado! Tu pedido ha sido confirmado.',
      RECHAZADO: 'El pago fue rechazado. Por favor, inténtalo de nuevo o usa otro método.',
      PENDIENTE: 'El pago está pendiente. Recibirás confirmación pronto.',
      EXPIRADO: 'El tiempo de pago expiró. Por favor, inicia el proceso nuevamente.',
      ERROR: message || 'Ocurrió un error procesando el pago. Inténtalo de nuevo.',
    };

    return {
      exito,
      estado,
      mensaje: mensajes[estado],
      ventaId,
      metodoPago,
      monto: parseFloat(params.amount) || undefined,
      fecha: new Date().toISOString(),
      comprobanteUrl: ventaId ? `/comprobante/${ventaId}` : undefined,
    };
  }

  // ==================== UTILIDADES ====================

  /** Genera una clave de idempotencia única (UUID v4) */
  generarIdempotencyKey(): string {
    return crypto.randomUUID();
  }

  /** Obtiene la configuración de PayU para el entorno actual */
  getPayUConfig(): PayUConfig {
    return { ...this.payuConfig };
  }

  /** Obtiene la configuración de Yape/Plin */
  getYapePlinConfig(): YapePlinConfig {
    return { ...this.yapePlinConfig };
  }

  /** Valida que el monto sea válido para PayU (mínimo 0.50) */
  validarMontoPayU(monto: number): { valido: boolean; mensaje?: string } {
    if (monto < 0.50) {
      return { valido: false, mensaje: 'El monto mínimo para PayU es S/ 0.50' };
    }
    if (monto > 999999.99) {
      return { valido: false, mensaje: 'El monto excede el límite permitido' };
    }
    return { valido: true };
  }

  /** Calcula el IGV (18%) y subtotal a partir del total */
  desglosarTotal(total: number): { subtotal: number; igv: number; total: number } {
    const igv = total * 0.18 / 1.18;
    const subtotal = total - igv;
    return {
      subtotal: Math.round(subtotal * 100) / 100,
      igv: Math.round(igv * 100) / 100,
      total: Math.round(total * 100) / 100,
    };
  }
}