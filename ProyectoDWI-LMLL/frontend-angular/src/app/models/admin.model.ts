/**
 * Modelos del PANEL DE ADMINISTRACIÓN (docs/API.md → "Administración").
 * Los nombres de los campos son exactamente los del backend.
 */

export type EstadoPedido = 'PENDIENTE' | 'PAGADO' | 'ENVIADO' | 'ENTREGADO' | 'CANCELADO';
export type EstadoReclamacion = 'PENDIENTE' | 'EN_REVISION' | 'ATENDIDO';

/** Variante vista desde inventario (`InventarioItemDTO`). */
export interface InventarioItem {
  detalleId: number;
  productoId: number | null;
  producto: string | null;
  sku: string;
  nombreCompleto: string;
  talla: string;
  color: string;
  marca: string;
  stock: number;
  /** Precio de venta de la variante (base + adicional, IGV incluido). */
  precio: number;
  critico: boolean;
}

/** `GET /api/admin/dashboard` (ADMIN, VENDEDOR). */
export interface DashboardDTO {
  totalProductos: number;
  productosDisponibles: number;
  totalVariantes: number;
  unidadesEnStock: number;
  totalClientes: number;
  totalUsuarios: number;
  ingresosTotales: number;
  /** Ventas cobradas hoy. */
  ingresosHoy: number;
  ingresosMesActual: number;
  ticketPromedio: number;
  ventasCobradas: number;
  totalPedidos: number;
  pedidosPorEstado: Partial<Record<EstadoPedido, number>>;
  reclamacionesPendientes: number;
  umbralStockCritico: number;
  stockCritico: InventarioItem[];
}

export interface PuntoIngreso {
  etiqueta: string;
  total: number;
}

/** `GET /api/admin/ingresos` (ADMIN). Sin `mes`: 12 puntos (Ene…Dic). Con `mes`: un punto por día. */
export interface IngresosDTO {
  anio: number;
  mes: number | null;
  periodo: 'ANUAL' | 'MENSUAL';
  total: number;
  puntos: PuntoIngreso[];
}

export interface ComprobanteDTO {
  ventaId: number;
  tipo: 'BOLETA' | 'FACTURA';
  serieCorrelativo: string;
  fechaEmision: string;
  subtotal: number;
  igv: number;
  total: number;
  metodoPago: string;
  pdfUrl: string;
}

export interface PedidoItemDTO {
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

export interface ClienteResumen {
  id: number;
  nombre: string;
  email: string;
  telefono: string | null;
  dni: string | null;
}

export interface PasoPedido {
  estado: EstadoPedido;
  titulo: string;
  completado: boolean;
  actual: boolean;
}

/** `PedidoDTO` tal como llega en administración (con `cliente`, sin `codigoEntrega`). */
export interface PedidoAdmin {
  id: number;
  codigoSeguimiento: string;
  estado: EstadoPedido;
  estadoDescripcion: string;
  total: number;
  fecha: string;
  items: PedidoItemDTO[];
  cantidadPrendas: number;
  direccionEnvio: string | null;
  telefonoContacto: string | null;
  codigoEntrega: string | null;
  comprobante: ComprobanteDTO | null;
  cliente: ClienteResumen | null;
  pasos: PasoPedido[];
  puedeConfirmarRecepcion: boolean;
}

/** Filtros de `GET /api/admin/pedidos`. `pagina` es 0-based. */
export interface FiltroPedidos {
  estado?: EstadoPedido | '';
  q?: string;
  /** `YYYY-MM-DD` (inclusive). */
  desde?: string;
  hasta?: string;
  pagina?: number;
  tamanio?: number;
}

/** Registro completo del Libro de Reclamaciones (`GET /api/admin/reclamaciones`). */
export interface Reclamacion {
  id: number;
  codigoReclamo: string;
  tipo: 'RECLAMO' | 'QUEJA';
  tipoDocumento: string;
  numeroDocumento: string;
  nombresApellidos: string;
  email: string;
  telefono: string | null;
  direccion: string | null;
  tipoBien: 'PRODUCTO' | 'SERVICIO';
  montoReclamado: number | null;
  descripcionBien: string;
  detalleReclamo: string;
  pedidoConsumidor: string;
  fechaRegistro: string;
  estado: EstadoReclamacion;
  respuestaProveedor: string | null;
}

/** Cuerpo de `POST /api/productos/{id}/variantes`. */
export interface NuevaVariante {
  talla: string;
  color: string;
  stock: number;
  precioAdicional?: number;
  sku?: string;
  marca?: string;
  descripcion?: string;
  imagenUrl?: string;
}
