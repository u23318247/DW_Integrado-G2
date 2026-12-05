import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductoService } from './producto.service';
import { PaginaDTO } from '../models/pagina.model';
import { Producto } from '../models/producto.model';
import { producto } from '../testing/productos.mock';

describe('ProductoService (panel)', () => {
  let servicio: ProductoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(ProductoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide /paginado con page/size y filtros del contrato, y recibe un PaginaDTO', () => {
    let recibido: PaginaDTO<Producto> | undefined;
    servicio
      .listarPaginado({ pagina: 1, tamanio: 10, texto: '  polo ', categoriaId: 2, genero: 'Mujer', orden: 'precio_asc', disponibilidad: false })
      .subscribe((p) => (recibido = p));

    const req = http.expectOne((r) => r.url === '/api/productos/paginado');
    const p = req.request.params;
    expect(req.request.method).toBe('GET');
    expect(p.get('page')).toBe('1');
    expect(p.get('size')).toBe('10');
    expect(p.get('texto')).toBe('polo');
    expect(p.get('categoriaId')).toBe('2');
    expect(p.get('genero')).toBe('Mujer');
    expect(p.get('orden')).toBe('precio_asc');
    expect(p.get('disponibilidad')).toBe('false');
    expect(p.has('sort')).toBe(false);

    const pagina: PaginaDTO<Producto> = {
      contenido: [producto({ id: 7 })], pagina: 1, tamanio: 10, totalElementos: 11, totalPaginas: 2, primera: false, ultima: true,
    };
    req.flush(pagina);
    expect(recibido?.contenido[0].id).toBe(7);
    expect(recibido?.totalElementos).toBe(11);
    expect(recibido?.ultima).toBe(true);
  });

  it('omite filtros vacíos, limita size a 100 y no manda orden por defecto', () => {
    servicio.listarPaginado({ tamanio: 500, texto: '   ', orden: 'relevancia', disponibilidad: null }).subscribe();
    const req = http.expectOne((r) => r.url === '/api/productos/paginado');
    expect(req.request.params.keys().sort()).toEqual(['page', 'size']);
    expect(req.request.params.get('size')).toBe('100');
    req.flush({ contenido: [], pagina: 0, tamanio: 100, totalElementos: 0, totalPaginas: 0, primera: true, ultima: true });
  });

  it('usa los verbos del contrato para crear, editar, activar, agregar variante y eliminar', () => {
    const cuerpo = { nombre: 'Polo', genero: 'Unisex' as const, precioBase: 59.9, disponibilidad: true, categoriaId: 1 };
    servicio.crearProducto(cuerpo).subscribe();
    servicio.actualizarProducto(3, cuerpo).subscribe();
    servicio.actualizarDisponibilidad(3, false).subscribe();
    servicio.agregarVariante(3, { talla: 'M', color: 'Negro', stock: 5 }).subscribe();
    servicio.eliminarProducto(3).subscribe();

    expect(http.expectOne({ method: 'POST', url: '/api/productos' }).request.body).toEqual(cuerpo);
    http.expectOne({ method: 'PUT', url: '/api/productos/3' }).flush({});
    expect(http.expectOne({ method: 'PATCH', url: '/api/productos/3/disponibilidad' }).request.body).toEqual({ disponibilidad: false });
    expect(http.expectOne({ method: 'POST', url: '/api/productos/3/variantes' }).request.body).toEqual({ talla: 'M', color: 'Negro', stock: 5 });
    http.expectOne({ method: 'DELETE', url: '/api/productos/3' }).flush(null);
  });
});
