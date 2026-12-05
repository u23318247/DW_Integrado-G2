import { producto, variante } from '../../testing/productos.mock';
import { ordenarTallas } from './talla.utils';
import {
  buscarVariante,
  coloresDe,
  descripcionDe,
  estaDisponible,
  precioDesde,
  seleccionInicial,
  stockDe,
  tallasDe,
} from './variantes.utils';

describe('variantes.utils', () => {
  const polo = producto({
    variantes: [
      variante({ color: 'Negro', talla: 'M', stock: 0 }),
      variante({ color: 'Negro', talla: 'S', stock: 4 }),
      variante({ color: 'Blanco', talla: 'XL', stock: 8, precioTotal: 55 }),
      variante({ color: 'Blanco', talla: 'L', stock: 2 }),
    ],
  });

  it('ordena tallas de forma natural sin duplicados', () => {
    expect(ordenarTallas(['XL', 'S', 'm', 'M', 'L'])).toEqual(['S', 'm', 'L', 'XL']);
    expect(ordenarTallas(['32', '28', '30'])).toEqual(['28', '30', '32']);
  });

  it('obtiene colores y tallas desde las variantes', () => {
    expect(coloresDe(polo)).toEqual(['Negro', 'Blanco']);
    expect(tallasDe(polo)).toEqual(['S', 'M', 'L', 'XL']);
  });

  it('calcula stock por color y por combinación', () => {
    expect(stockDe(polo, 'Negro')).toBe(4);
    expect(stockDe(polo, 'Negro', 'M')).toBe(0);
    expect(stockDe(polo, 'Blanco', 'XL')).toBe(8);
  });

  it('busca la variante exacta de color y talla', () => {
    expect(buscarVariante(polo, 'Blanco', 'L')?.stock).toBe(2);
    expect(buscarVariante(polo, 'Rojo', 'L')).toBeUndefined();
  });

  it('preselecciona la primera combinación con stock', () => {
    expect(seleccionInicial(polo)).toEqual({ color: 'Negro', talla: 'S' });
  });

  it('usa el menor precio con stock como "desde"', () => {
    expect(precioDesde(polo)).toBe(50);
  });

  it('marca como no disponible si está deshabilitado o sin stock', () => {
    expect(estaDisponible(polo)).toBe(true);
    expect(estaDisponible({ ...polo, disponibilidad: false })).toBe(false);
    expect(estaDisponible(producto({ variantes: [variante({ stock: 0 })] }))).toBe(false);
  });

  it('limpia la "Línea" interna de la descripción', () => {
    expect(descripcionDe(polo)).toBe('Algodón pima.');
  });
});
