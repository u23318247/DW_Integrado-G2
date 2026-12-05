import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CartService } from './cart.service';
import { producto, variante } from '../testing/productos.mock';

describe('CartService', () => {
  let cart: CartService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    cart = TestBed.inject(CartService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('agrega variantes, suma cantidades y respeta el stock', () => {
    const p = producto();
    const v = variante({ stock: 3, precioTotal: 100 });
    expect(cart.agregar(p, v, 2)).toBe(true);
    expect(cart.agregar(p, v, 5)).toBe(true);
    expect(cart.items().length).toBe(1);
    expect(cart.items()[0].cantidad).toBe(3);
    expect(cart.agregar(p, v)).toBe(false);
    expect(cart.totalItems()).toBe(3);
  });

  it('calcula total con IGV incluido y su desglose', () => {
    cart.agregar(producto(), variante({ precioTotal: 118, stock: 5 }));
    expect(cart.importeProductos()).toBe(118);
    expect(cart.total()).toBe(118);
    expect(cart.subtotal()).toBe(100);
    expect(cart.igv()).toBe(18);
  });

  it('persiste la bolsa en localStorage', () => {
    cart.agregar(producto(), variante({ precioTotal: 50 }));
    const guardado = JSON.parse(localStorage.getItem('carritoLlama') ?? '[]');
    expect(guardado.length).toBe(1);
  });

  it('actualiza cantidades y elimina ítems', () => {
    cart.agregar(producto(), variante({ stock: 10 }));
    const clave = cart.claveDe(cart.items()[0]);
    cart.actualizarCantidad(clave, 4);
    expect(cart.items()[0].cantidad).toBe(4);
    cart.actualizarCantidad(clave, 50);
    expect(cart.items()[0].cantidad).toBe(10);
    cart.eliminar(clave);
    expect(cart.estaVacia()).toBe(true);
  });

  it('aplica un cupón válido del backend', () => {
    cart.agregar(producto(), variante({ precioTotal: 200, stock: 5 }));
    let valido = false;
    cart.aplicarCupon('lmll10').subscribe((r) => (valido = r.valido));
    const req = http.expectOne((r) => r.url === '/api/cupones/validar');
    expect(req.request.params.get('codigo')).toBe('LMLL10');
    req.flush({ valido: true, codigo: 'LMLL10', porcentajeDescuento: 10 });
    expect(valido).toBe(true);
    expect(cart.descuento()).toBe(20);
    expect(cart.total()).toBe(180);
  });

  it('devuelve el mensaje del backend si el cupón no es válido', () => {
    let mensaje = '';
    cart.aplicarCupon('NOEXISTE').subscribe((r) => (mensaje = r.mensaje ?? ''));
    http
      .expectOne((r) => r.url === '/api/cupones/validar')
      .flush({ valido: false, mensaje: 'Cupón no encontrado.' }, { status: 400, statusText: 'Bad Request' });
    expect(mensaje).toBe('Cupón no encontrado.');
    expect(cart.cupon()).toBeNull();
  });

  it('suma el envío estimado y lo vuelve gratis al superar el umbral', () => {
    cart.agregar(producto(), variante({ precioTotal: 100, stock: 10 }));
    cart.estimarEnvio('Miraflores').subscribe();
    http
      .expectOne((r) => r.url === '/api/envio/calcular')
      .flush({ distrito: 'Miraflores', zona: 'Lima Metropolitana', costoEnvio: 12, envioGratisDesde: 299, tiempoEstimado: '24 horas' });
    expect(cart.costoEnvio()).toBe(12);
    expect(cart.total()).toBe(112);

    cart.actualizarCantidad(cart.claveDe(cart.items()[0]), 3);
    expect(cart.faltaParaEnvioGratis()).toBe(0);
    expect(cart.costoEnvio()).toBe(0);
    expect(cart.total()).toBe(300);
  });

  it('abre y cierra el panel lateral', () => {
    cart.abrir();
    expect(cart.abierta()).toBe(true);
    cart.alternar();
    expect(cart.abierta()).toBe(false);
  });
});
