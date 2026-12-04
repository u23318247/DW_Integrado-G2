/**
 * Modelos de Pagos y Órdenes
 * Equivalentes a los DTOs y entidades del backend (proyectomdweb)
 */

export type PaymentMethod = 'TARJETA_CREDITO' | 'TARJETA_DEBITO' | 'YAPE' | 'PLIN' | 'EFECTIVO' | 'PAYPAL';

export type PaymentStatus = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'EXPIRADO' | 'ERROR';

export type OrderStatus = 'PENDIENTE' | 'PAGADO' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';

export type ComprobanteType = 'BOLETA' | 'FACTURA';

/** DTO para crear intento de pago (Yape/Plin) - POST /api/pagos/crear-intento */
export interface CrearIntentoPagoRequest {
  metodoPago: 'YAPE' | 'PLIN';
  monto: number;
}

/** Respuesta al crear intento de pago */
export interface CrearIntentoPagoResponse {
  codigoOperacion: string;
  qrPayload: string;           // "LMLL://pagar?op=..." para generar QR
  estado: PaymentStatus;       // 'PENDIENTE'
  expiraEnSegundos: number;    // 300 (5 min)
}

/** Request para confirmar pago Yape/Plin - POST /api/pagos/confirmar */
export interface ConfirmarPagoRequest {
  codigoOperacion: string;
}

/** Respuesta al confirmar/consultar pago */
export interface PagoEstadoResponse {
  codigoOperacion: string;
  estado: PaymentStatus;
  monto: number;
  metodoPago: PaymentMethod;
  fechaCreacion: string;       // ISO 8601
  fechaActualizacion?: string;
}

/** Datos del cliente para checkout (equivalente a CheckoutRequestDTO del backend) */
export interface CheckoutClienteData {
  dni: string;
  nombres: string;
  apellidos: string;
  email: string;
  telefono: string;
  direccion: string;
  distrito: string;
  provincia: string;
  departamento: string;
  referencia?: string;         // Referencia adicional (opcional)
  tipoComprobante: ComprobanteType;
  ruc?: string;                // Solo si FACTURA
  razonSocial?: string;        // Solo si FACTURA
}

/** Item del carrito para enviar al backend */
export interface CheckoutItem {
  productoId: number;
  productoDetalleId?: number;  // Variante específica (SKU)
  nombre: string;
  precio: number;
  cantidad: number;
  talla?: string;
  color?: string;
  sku?: string;
}

/** Request completo de checkout (para endpoint futuro /api/checkout) */
export interface CheckoutRequest {
  cliente: CheckoutClienteData;
  items: CheckoutItem[];
  metodoPago: PaymentMethod;
  total: number;
  idempotencyKey: string;      // UUID generado en frontend
  cuponCodigo?: string;        // Opcional
  envioCosto?: number;         // Opcional, calculado por backend
}

/** Respuesta del backend al iniciar checkout con PayU */
export interface CheckoutPayUResponse {
  /** HTML del formulario auto-submit a PayU (para document.write) */
  payuFormHtml: string;
  /** O alternativamente: URL a la que redirigir */
  redirectUrl?: string;
  /** Datos de la venta/pedido creados */
  ventaId: number;
  pedidoId: number;
  referenceCode: string;       // "LMLL-VENTA-{id}"
  serieCorrelativo: string;    // "B001-000123" o "F001-000123"
}

/** Respuesta del callback de PayU (query params en /pago-resultado) */
export interface PayUCallbackParams {
  transactionState: string;    // '4' = APROBADO, '6' = RECHAZADO, '104' = ERROR
  referenceCode: string;       // "LMLL-VENTA-{id}"
  signature: string;           // Firma SHA-256 de validación
  merchantId: string;
  referenceSale: string;
  amount: string;
  currency: string;
  transactionId: string;
  description: string;
  message?: string;            // Mensaje de error si falló
  lapPaymentMethod?: string;   // Método usado en PayU (VISA, MASTERCARD, YAPE, PAYPAL, etc.)
  lapPaymentMethodType?: string;
  /** Parámetros adicionales que PayU puede enviar */
  [key: string]: string | undefined;
}

/** Resultado procesado para mostrar en UI */
export interface PagoResultado {
  exito: boolean;
  estado: PaymentStatus;
  mensaje: string;
  ventaId?: number;
  pedidoId?: number;
  serieCorrelativo?: string;
  codigoEntrega?: string;      // PIN 4 dígitos para recojo
  monto?: number;
  metodoPago?: PaymentMethod;
  fecha?: string;
  comprobanteUrl?: string;     // /comprobante/{ventaId}
}

/** Pedido del usuario (GET /api/pedidos?usuarioId=) */
export interface PedidoResumen {
  id: number;
  codigoEntrega: string;       // PIN 4 dígitos
  estado: OrderStatus;
  total: number;
  fechaCreacion: string;       // ISO 8601
  itemsCount: number;
  primeraImagen?: string;      // Imagen del primer producto
  serieCorrelativo?: string;   // Serie del comprobante (opcional en resumen)
  comprobante?: ComprobanteInfo; // Info básica del comprobante (opcional)
}

/** Detalle completo de pedido (GET /api/pedidos/{id}) */
export interface PedidoDetalle extends PedidoResumen {
  items: PedidoItem[];
  direccionEnvio: string;
  telefonoContacto: string;
  comprobante?: ComprobanteInfo;
  historialEstados: HistorialEstado[];
}

export interface PedidoItem {
  productoId: number;
  nombre: string;
  imagen: string;
  precio: number;
  cantidad: number;
  talla?: string;
  color?: string;
  sku?: string;
  subtotal: number;
}

export interface ComprobanteInfo {
  id: number;                  // ventaId
  tipo: ComprobanteType;
  serieCorrelativo: string;
  fechaEmision: string;
  subtotal: number;
  igv: number;
  total: number;
  metodoPago: PaymentMethod;
  pdfUrl?: string;             // Si backend genera PDF
  htmlUrl: string;             // /comprobante/{id} (Thymeleaf)
}

export interface HistorialEstado {
  estado: OrderStatus;
  fecha: string;
  descripcion?: string;
}

/** Configuración de PayU (solo datos públicos, NO secretos) */
export interface PayUConfig {
  merchantId: string;          // '508029' (Sandbox Perú)
  accountId: string;           // '512323'
  sandboxUrl: string;          // 'https://sandbox.checkout.payulatam.com/ppp-web-gateway-payu/'
  productionUrl: string;       // 'https://checkout.payulatam.com/ppp-web-gateway-payu/'
  currency: 'PEN';
  testMode: boolean;
}

/** Configuración Yape/Plin */
export interface YapePlinConfig {
  qrBaseUrl: string;           // 'https://api.qrserver.com/v1/create-qr-code/'
  qrSize: number;              // 300
  pollingIntervalMs: number;   // 3000 (3 segundos)
  pollingMaxAttempts: number;  // 100 (5 minutos = 300s / 3s)
}

/** Constantes de validación */
export const PAGO_CONSTANTS = {
  MINIMO_PAGO: 0.50,           // Mínimo 50 céntimos (backend valida 49.90)
  IGV_PORCENTAJE: 0.18,        // 18%
  IDEMPOTENCY_TTL_MIN: 15,     // TTL en backend (minutos)
  YAPE_QR_EXPIRA_SEG: 300,     // 5 minutos
  PAYU_CALLBACK_STATES: {
    APROBADO: '4',
    RECHAZADO: '6',
    PENDIENTE: '7',
    ERROR: '104',
  } as const,
} as const;

/** Type guards */
export function isPaymentAprobado(estado: PaymentStatus): boolean {
  return estado === 'APROBADO';
}

export function isOrderPagado(estado: OrderStatus): boolean {
  return estado === 'PAGADO';
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  const labels: Record<PaymentMethod, string> = {
    TARJETA_CREDITO: 'Tarjeta de Crédito',
    TARJETA_DEBITO: 'Tarjeta de Débito',
    YAPE: 'Yape',
    PLIN: 'Plin',
    EFECTIVO: 'Efectivo / Contraentrega',
    PAYPAL: 'PayPal',
  };
  return labels[method] || method;
}

export function getOrderStatusLabel(status: OrderStatus): string {
  const labels: Record<OrderStatus, string> = {
    PENDIENTE: 'Pendiente de pago',
    PAGADO: 'Pagado',
    ENVIADO: 'Enviado',
    ENTREGADO: 'Entregado',
    CANCELADO: 'Cancelado',
  };
  return labels[status] || status;
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  const labels: Record<PaymentStatus, string> = {
    PENDIENTE: 'Pendiente',
    APROBADO: 'Aprobado',
    RECHAZADO: 'Rechazado',
    EXPIRADO: 'Expirado',
    ERROR: 'Error',
  };
  return labels[status] || status;
}