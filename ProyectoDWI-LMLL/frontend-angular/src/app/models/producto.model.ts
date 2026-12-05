/** Variante vendible de un producto (talla + color + marca). `GET /api/productos` → `variantes[]`. */
export interface ProductoDetalle {
  id: number;
  sku: string;
  nombreCompleto: string;
  imagenUrl: string;
  marca: string;
  talla: string;
  color: string;
  descripcion: string;
  stock: number;
  precioBase: number;
  precioAdicional: number;
  /** Precio final de la variante en PEN (IGV incluido). */
  precioTotal: number;
}

/** Producto del catálogo (`ProductoDTO` del backend). */
export interface Producto {
  id?: number;
  nombre: string;
  /** "Hombre" | "Mujer" | "Unisex" */
  genero: string;
  imagenUrl: string;
  precioBase: number;
  disponibilidad: boolean;
  categoriaId: number;
  categoriaNombre?: string;
  tallas?: string[];
  colores?: string[];
  variantes?: ProductoDetalle[];
}
