/**
 * Modelos de compra, pedidos, comprobantes, seguimiento y reclamaciones.
 * Siguen el contrato de `docs/API.md` (secciones 4, 6, 7 y 8).
 */

// ---------------------------------------------------------------------------
// Tipos básicos
// ---------------------------------------------------------------------------

/** Métodos de la pasarela (`pago.metodo` en `POST /api/checkout`). */
export type PaymentMethod = 'TARJETA_CREDITO' | 'TARJETA_DEBITO' | 'YAPE' | 'PLIN';

/** Estado de un pedido. Una compra aprobada nace en `PAGADO`. */
export type OrderStatus = 'PENDIENTE' | 'PAGADO' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';

export type ComprobanteType = 'BOLETA' | 'FACTURA';

// ---------------------------------------------------------------------------
// Cotización y checkout (POST /api/checkout/cotizar y POST /api/checkout)
// ---------------------------------------------------------------------------

/** `ItemCarritoRequest`: el backend solo confía en la variante y la cantidad. */
export interface ItemCarrito {
  varianteId: number;
  cantidad: number;
}

export interface CotizacionRequest {
  items: ItemCarrito[];
  cuponCodigo?: string | null;
  distrito?: string | null;
}

export interface LineaCotizacion {
  varianteId: number;
  productoId: number | null;
  sku: string | null;
  nombre: string | null;
  talla: string | null;
  color: string | null;
  imagenUrl: string | null;
  precioUnitario: number | null;
  cantidad: number;
  subtotal: number | null;
  stockDisponible: number;
  disponible: boolean;
  problema: string | null;
}

export interface CuponCotizacion {
  valido: boolean;
  codigo: string;
  porcentajeDescuento: number | null;
  descuento: number | null;
  totalConDescuento: number | null;
  mensaje: string;
}

export interface EnvioCotizacion {
  distrito: string;
  zona: string;
  costoEnvio: number;
  envioGratisDesde: number;
  tiempoEstimado: string;
}

/** `CotizacionDTO`: resumen oficial del carrito (precios, stock, cupón, envío e IGV). */
export interface Cotizacion {
  valido: boolean;
  problemas: string[];
  items: LineaCotizacion[];
  cantidadPrendas: number;
  subtotal: number;
  cupon: CuponCotizacion | null;
  descuento: number;
  envio: EnvioCotizacion | null;
  costoEnvio: number;
  /** Lo que se cobra (IGV incluido). */
  total: number;
  opGravada: number;
  igv: number;
  moneda: string;
}

export interface CheckoutCliente {
  nombres: string;
  apellidos: string;
  dni: string;
  email: string;
  telefono: string;
}

export interface CheckoutEnvio {
  direccion: string;
  distrito: string;
  provincia?: string | null;
  departamento?: string | null;
  referencia?: string | null;
}

export interface CheckoutPago {
  metodo: PaymentMethod;
  numeroTarjeta?: string;
  titular?: string;
  /** MM/AA */
  vencimiento?: string;
  cvv?: string;
  celular?: string;
  codigoAprobacion?: string;
}

export interface CheckoutRequest {
  items: ItemCarrito[];
  cliente: CheckoutCliente;
  envio: CheckoutEnvio;
  tipoComprobante: ComprobanteType;
  ruc: string | null;
  razonSocial: string | null;
  cuponCodigo: string | null;
  pago: CheckoutPago;
  idempotencyKey: string;
}

/** `PagoDTO`: resultado de la pasarela. */
export interface PagoInfo {
  codigoOperacion: string;
  estado: string;
  metodo: string;
  /** Ej. "VISA **** 1111" */
  medio: string;
  monto: number;
  moneda: string;
  /** "SIMULADO" en local. */
  modo: string;
  fecha: string;
}

/** Respuesta `201` de `POST /api/checkout`. */
export interface CheckoutResponse {
  pedidoId: number;
  codigoSeguimiento: string;
  estado: OrderStatus;
  mensaje: string;
  pago: PagoInfo;
  comprobante: Comprobante;
  resumen: Cotizacion;
  codigoEntrega: string;
  direccionEnvio: string;
  telefonoContacto: string;
}

/** `GET /api/pagos/config`: datos de la pasarela simulada para la pantalla de pago. */
export interface PagoConfig {
  modo: string;
  moneda: string;
  mensaje: string;
  metodos: PaymentMethod[];
  tarjetasPrueba: { numero: string; marca: string; resultado: string }[];
  tarjetaIndicaciones: string;
  billeteraPrueba: { celular: string; codigoAprobado: string; codigoRechazado: string };
}

// ---------------------------------------------------------------------------
// Pedidos y comprobantes (GET /api/mis-pedidos)
// ---------------------------------------------------------------------------

/** `ComprobanteDTO` */
export interface Comprobante {
  ventaId: number;
  tipo: ComprobanteType;
  serieCorrelativo: string;
  fechaEmision: string;
  /** Operación gravada (sin IGV). */
  subtotal: number;
  igv: number;
  total: number;
  metodoPago: string;
  pdfUrl: string;
}

/** Prenda comprada (foto del momento de la compra). */
export interface PedidoItem {
  productoId: number | null;
  varianteId: number | null;
  sku: string | null;
  nombre: string;
  imagen: string | null;
  talla: string | null;
  color: string | null;
  cantidad: number;
  precio: number;
  subtotal: number;
}

/** Paso de la línea de tiempo del pedido. */
export interface PasoPedido {
  estado: OrderStatus;
  titulo: string;
  completado: boolean;
  actual: boolean;
}

/** `PedidoDTO` (mis pedidos). */
export interface Pedido {
  id: number;
  codigoSeguimiento: string;
  estado: OrderStatus;
  estadoDescripcion: string;
  total: number;
  fecha: string;
  items: PedidoItem[];
  cantidadPrendas: number;
  direccionEnvio: string | null;
  telefonoContacto: string | null;
  /** PIN de entrega (solo en mis pedidos). */
  codigoEntrega: string | null;
  comprobante: Comprobante | null;
  pasos: PasoPedido[];
  puedeConfirmarRecepcion: boolean;
}

/** `GET /api/seguimiento/{codigo}`: sin datos sensibles. */
export interface Seguimiento {
  codigoSeguimiento: string;
  estado: OrderStatus;
  estadoDescripcion: string;
  mensaje: string;
  fechaCompra: string;
  /** Ej. "Antonela J." */
  cliente: string;
  pasos: PasoPedido[];
}

// ---------------------------------------------------------------------------
// Libro de reclamaciones (POST /api/reclamaciones)
// ---------------------------------------------------------------------------

export type TipoReclamacion = 'RECLAMO' | 'QUEJA';
export type TipoDocumento = 'DNI' | 'CE' | 'RUC' | 'PASAPORTE';
export type TipoBien = 'PRODUCTO' | 'SERVICIO';

export interface ReclamacionRequest {
  tipo: TipoReclamacion;
  tipoDocumento: TipoDocumento;
  numeroDocumento: string;
  nombresApellidos: string;
  email: string;
  telefono?: string | null;
  direccion?: string | null;
  tipoBien: TipoBien;
  montoReclamado?: number | null;
  descripcionBien: string;
  detalleReclamo: string;
  pedidoConsumidor: string;
}

/** Constancia (`201`) de `POST /api/reclamaciones`. */
export interface ReclamacionConstancia {
  codigoReclamo: string;
  estado: string;
  fechaRegistro: string;
  plazoDiasHabiles: number;
  mensaje: string;
}

/** `GET /api/reclamaciones/{codigo}` */
export interface ReclamacionEstado {
  codigoReclamo: string;
  tipo: TipoReclamacion;
  estado: string;
  fechaRegistro: string;
  respuestaProveedor: string | null;
  plazoDiasHabiles: number;
}

// ---------------------------------------------------------------------------
// Etiquetas
// ---------------------------------------------------------------------------

export function getPaymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    TARJETA_CREDITO: 'Tarjeta de crédito',
    TARJETA_DEBITO: 'Tarjeta de débito',
    YAPE: 'Yape',
    PLIN: 'Plin',
  };
  return labels[method] ?? method;
}

export function getOrderStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    PENDIENTE: 'Pendiente de pago',
    PAGADO: 'Pagado',
    ENVIADO: 'En camino',
    ENTREGADO: 'Entregado',
    CANCELADO: 'Cancelado',
  };
  return labels[status] ?? status;
}
