import { Producto, ProductoDetalle } from '../models';

let siguienteId = 1;

/** Crea una variante de prueba. */
export function variante(parcial: Partial<ProductoDetalle> = {}): ProductoDetalle {
  const id = siguienteId++;
  return {
    id,
    sku: `SKU-${id}`,
    nombreCompleto: 'Prenda',
    imagenUrl: 'img.jpg',
    marca: 'LMLL',
    talla: 'M',
    color: 'Negro',
    descripcion: 'Algodón pima. Línea Adulto.',
    stock: 10,
    precioBase: 50,
    precioAdicional: 0,
    precioTotal: 50,
    ...parcial,
  };
}

/** Crea un producto de prueba. */
export function producto(parcial: Partial<Producto> = {}): Producto {
  return {
    id: siguienteId++,
    nombre: 'Polo Oversize',
    genero: 'Unisex',
    imagenUrl: 'polo.jpg',
    precioBase: 50,
    disponibilidad: true,
    categoriaId: 1,
    categoriaNombre: 'Polos',
    tallas: [],
    colores: [],
    variantes: [variante()],
    ...parcial,
  };
}
