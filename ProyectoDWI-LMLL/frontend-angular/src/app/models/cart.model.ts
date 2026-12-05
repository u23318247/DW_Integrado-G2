/** Ítem de la bolsa de compras (se guarda en localStorage con la clave `carritoLlama`). */
export interface CartItem {
  /** ID de la variante (`ProductoDetalle.id`). */
  id?: number;
  productoId?: number;
  /** SKU de la variante; identifica el ítem dentro de la bolsa. */
  sku?: string;
  nombre: string;
  /** Precio unitario en PEN, IGV incluido. */
  precio: number;
  cantidad: number;
  imagen: string;
  talla?: string;
  color?: string;
  marca?: string;
  /** Stock disponible de la variante al momento de agregarla. */
  stockMaximo?: number;
}

/** Cupón validado por `GET /api/cupones/validar`. */
export interface CuponAplicado {
  codigo: string;
  porcentajeDescuento: number;
}

/** Respuesta de `GET /api/cupones/validar`. */
export interface ValidacionCupon {
  valido: boolean;
  mensaje?: string;
  codigo?: string;
  porcentajeDescuento?: number;
  descuento?: number;
  totalConDescuento?: number;
}

/** Respuesta de `GET /api/envio/calcular`. */
export interface EnvioEstimado {
  distrito: string;
  zona: string;
  costoEnvio: number;
  envioGratisDesde: number;
  tiempoEstimado: string;
}
