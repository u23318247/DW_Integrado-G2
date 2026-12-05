import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, of, shareReplay } from 'rxjs';
import { CartItem } from '../models/cart.model';
import {
  CheckoutRequest,
  CheckoutResponse,
  Cotizacion,
  CotizacionRequest,
  ItemCarrito,
  PagoConfig,
} from '../models/payment';

/** Clave de sessionStorage con la última compra aprobada (para /pago-resultado). */
const CLAVE_ULTIMA_COMPRA = 'lmll_ultima_compra';

/** Configuración por defecto si `/api/pagos/config` no responde (pasarela simulada). */
export const PAGO_CONFIG_RESPALDO: PagoConfig = {
  modo: 'SIMULADO',
  moneda: 'PEN',
  mensaje: 'Pasarela en modo de prueba: no se realizan cobros reales.',
  metodos: ['TARJETA_CREDITO', 'TARJETA_DEBITO', 'YAPE', 'PLIN'],
  tarjetasPrueba: [
    { numero: '4111111111111111', marca: 'VISA', resultado: 'APROBADO' },
    { numero: '5555555555554444', marca: 'MASTERCARD', resultado: 'APROBADO' },
    { numero: '4000000000000002', marca: 'VISA', resultado: 'RECHAZADO (fondos insuficientes)' },
  ],
  tarjetaIndicaciones: 'Cualquier titular, vencimiento futuro (MM/AA) y CVV de 3 dígitos.',
  billeteraPrueba: { celular: '987654321', codigoAprobado: '123456', codigoRechazado: '000000' },
};

/**
 * Compra con la pasarela (docs/API.md → sección 6):
 * cotización oficial del carrito, configuración de la pasarela y `POST /api/checkout`.
 */
@Injectable({ providedIn: 'root' })
export class PaymentService {
  private readonly http = inject(HttpClient);
  private config$?: Observable<PagoConfig>;

  /** Ítems que entiende el backend (`varianteId` + `cantidad`). Omite los que no tienen variante. */
  itemsParaApi(items: CartItem[]): ItemCarrito[] {
    return items
      .filter((i) => Number.isFinite(Number(i.id)) && Number(i.id) > 0)
      .map((i) => ({ varianteId: Number(i.id), cantidad: i.cantidad }));
  }

  /** `POST /api/checkout/cotizar`: precios, stock, cupón, envío e IGV oficiales. */
  cotizar(req: CotizacionRequest): Observable<Cotizacion> {
    return this.http.post<Cotizacion>('/api/checkout/cotizar', req);
  }

  /** `POST /api/checkout`: valida, cobra con la pasarela y registra el pedido. */
  pagar(req: CheckoutRequest): Observable<CheckoutResponse> {
    return this.http.post<CheckoutResponse>('/api/checkout', req);
  }

  /** `GET /api/pagos/config` (cacheado). Nunca falla: usa los datos de prueba por defecto. */
  obtenerConfig(): Observable<PagoConfig> {
    this.config$ ??= this.http.get<PagoConfig>('/api/pagos/config').pipe(
      catchError(() => of(PAGO_CONFIG_RESPALDO)),
      shareReplay(1),
    );
    return this.config$;
  }

  /** Clave de idempotencia (un UUID por intento de compra). */
  generarIdempotencyKey(): string {
    try {
      return crypto.randomUUID();
    } catch {
      return `lmll-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }
  }

  // ---------- Última compra (para la página de resultado) ----------

  guardarUltimaCompra(res: CheckoutResponse): void {
    try {
      sessionStorage.setItem(CLAVE_ULTIMA_COMPRA, JSON.stringify(res));
    } catch {
      // Sin sessionStorage: la página de resultado consulta /api/mis-pedidos/{id}.
    }
  }

  leerUltimaCompra(): CheckoutResponse | null {
    try {
      const raw = sessionStorage.getItem(CLAVE_ULTIMA_COMPRA);
      return raw ? (JSON.parse(raw) as CheckoutResponse) : null;
    } catch {
      return null;
    }
  }

  borrarUltimaCompra(): void {
    try {
      sessionStorage.removeItem(CLAVE_ULTIMA_COMPRA);
    } catch {
      // nada
    }
  }
}
