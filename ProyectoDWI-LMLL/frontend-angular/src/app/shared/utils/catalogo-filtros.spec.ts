import { producto, variante } from '../../testing/productos.mock';
import {
  aQueryParams,
  contarFiltrosActivos,
  filtrarProductos,
  FILTROS_VACIOS,
  leerFiltros,
  ordenarProductos,
  paginar,
} from './catalogo-filtros';

describe('catalogo-filtros', () => {
  const jean = producto({
    id: 1,
    nombre: 'Jean Recto Clásico',
    genero: 'Mujer',
    categoriaNombre: 'Pantalones',
    variantes: [variante({ precioTotal: 99.9, color: 'Celeste' })],
  });
  const polo = producto({
    id: 2,
    nombre: 'Polo Oversize',
    genero: 'Unisex',
    categoriaNombre: 'Polos',
    variantes: [variante({ precioTotal: 49.9 })],
  });
  const camisa = producto({
    id: 3,
    nombre: 'Camisa de lino',
    genero: 'Hombre',
    categoriaNombre: 'Superiores',
    variantes: [variante({ precioTotal: 51.5, stock: 0 })],
  });
  const todos = [jean, polo, camisa];

  it('lee los query params y descarta valores inválidos', () => {
    const f = leerFiltros({ genero: 'Hombre', pagina: '-3', orden: 'xyz', min: 'abc', max: '150', categoria: 'Joyería y Pines' });
    expect(f.genero).toBe('hombre');
    expect(f.pagina).toBe(1);
    expect(f.orden).toBe('relevancia');
    expect(f.min).toBeNull();
    expect(f.max).toBe(150);
    expect(f.categoria).toBe('joyeria-y-pines');
  });

  it('serializa a query params quitando los valores por defecto', () => {
    expect(aQueryParams({ q: '', pagina: 1, orden: 'relevancia', genero: 'mujer' })).toEqual({
      q: null,
      pagina: null,
      orden: null,
      genero: 'mujer',
    });
  });

  it('filtra por categoría, búsqueda y precio', () => {
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, categoria: 'polos' })).toEqual([polo]);
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, q: 'jean celeste' })).toEqual([jean]);
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, min: 50, max: 100 })).toEqual([jean, camisa]);
  });

  it('el género "hombre" incluye prendas unisex', () => {
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, genero: 'hombre' })).toEqual([polo, camisa]);
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, genero: 'unisex' })).toEqual([polo]);
  });

  it('filtra solo disponibles y favoritos', () => {
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, disponible: true })).toEqual([jean, polo]);
    expect(filtrarProductos(todos, { ...FILTROS_VACIOS, favoritos: true }, new Set([3]))).toEqual([camisa]);
  });

  it('ordena por precio y deja lo agotado al final en "recomendados"', () => {
    expect(ordenarProductos(todos, 'precio-asc').map((p) => p.id)).toEqual([2, 3, 1]);
    expect(ordenarProductos(todos, 'relevancia').map((p) => p.id)).toEqual([1, 2, 3]);
    expect(ordenarProductos([camisa, jean], 'relevancia').map((p) => p.id)).toEqual([1, 3]);
  });

  it('pagina y ajusta páginas fuera de rango', () => {
    const lista = Array.from({ length: 25 }, (_, i) => i);
    expect(paginar(lista, 3, 12)).toEqual({ items: [24], pagina: 3, totalPaginas: 3, total: 25 });
    expect(paginar(lista, 99, 12).pagina).toBe(3);
  });

  it('cuenta filtros activos', () => {
    expect(contarFiltrosActivos({ ...FILTROS_VACIOS, q: 'x', min: 10, orden: 'nombre' })).toBe(2);
  });
});
