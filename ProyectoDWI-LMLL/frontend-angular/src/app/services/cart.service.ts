import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { CartItem, CuponAplicado, EnvioEstimado, ValidacionCupon } from '../models/cart.model';
import { Producto, ProductoDetalle } from '../models/producto.model';
import { PedidoItem } from '../models/payment';
import { ConfigService } from './config.service';
import { ToastService } from './toast.service';

/** Tasa del IGV peruano. Los precios del catálogo YA incluyen IGV. */
export const TASA_IGV = 0.18;
/** Umbral de envío gratis por defecto (el backend lo confirma en /api/envio/calcular). */
export const ENVIO_GRATIS_DESDE = 299;

interface ExtrasGuardados {
  cupon?: CuponAplicado | null;
  envio?: EnvioEstimado | null;
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * ÚNICA fuente de verdad de la bolsa de compras (signals + localStorage).
 * La usan el header (contador), el cart-drawer, la página /carrito y /pago.
 *
 * Importes (todos en PEN):
 *   importeProductos = Σ precio × cantidad (IGV incluido)
 *   descuento        = cupón (% sobre importeProductos)
 *   costoEnvio       = estimado de envío (0 si supera el umbral de envío gratis)
 *   total            = importeProductos − descuento + costoEnvio   ← lo que se cobra
 *   subtotal / igv   = desglose del total (op. gravada + IGV 18 %), como en la boleta
 */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly STORAGE_KEY = 'carritoLlama';
  private readonly EXTRAS_KEY = 'carritoLlama_extras';
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly toast = inject(ToastService);
  private revalidacion?: ReturnType<typeof setTimeout>;

  // ---------- Estado ----------
  readonly items = signal<CartItem[]>(this.leer<CartItem[]>(this.STORAGE_KEY, []).filter(esItemValido));
  /** Panel lateral (cart-drawer) abierto. */
  readonly abierta = signal(false);
  readonly cupon = signal<CuponAplicado | null>(this.leerExtras().cupon ?? null);
  readonly envio = signal<EnvioEstimado | null>(this.leerExtras().envio ?? null);

  // ---------- Derivados ----------
  readonly totalItems = computed(() => this.items().reduce((acc, i) => acc + i.cantidad, 0));
  readonly estaVacia = computed(() => this.items().length === 0);
  readonly importeProductos = computed(() =>
    redondear(this.items().reduce((acc, i) => acc + i.precio * i.cantidad, 0)),
  );
  readonly descuento = computed(() => {
    const cupon = this.cupon();
    return cupon ? redondear((this.importeProductos() * cupon.porcentajeDescuento) / 100) : 0;
  });
  readonly envioGratisDesde = computed(() => this.envio()?.envioGratisDesde ?? ENVIO_GRATIS_DESDE);
  /** Cuánto falta para el envío gratis (0 si ya aplica). */
  readonly faltaParaEnvioGratis = computed(() =>
    Math.max(0, redondear(this.envioGratisDesde() - (this.importeProductos() - this.descuento()))),
  );
  readonly costoEnvio = computed(() => {
    const envio = this.envio();
    if (!envio || this.faltaParaEnvioGratis() === 0) return 0;
    return redondear(envio.costoEnvio);
  });
  readonly total = computed(() =>
    redondear(Math.max(0, this.importeProductos() - this.descuento() + this.costoEnvio())),
  );
  /** Operación gravada (total sin IGV). */
  readonly subtotal = computed(() => redondear(this.total() / (1 + TASA_IGV)));
  /** IGV contenido en el total. */
  readonly igv = computed(() => redondear(this.total() - this.subtotal()));

  // ---------- Bolsa ----------

  /** Identificador estable de un ítem (SKU de la variante). */
  claveDe(item: CartItem): string {
    return item.sku || `${item.productoId}-${item.talla ?? ''}-${item.color ?? ''}`;
  }

  /**
   * Agrega una variante concreta. Devuelve false si no hay stock suficiente.
   * Muestra un toast con la acción "Ver bolsa".
   */
  agregar(producto: Producto, variante: ProductoDetalle, cantidad = 1): boolean {
    const stock = Math.max(0, Number(variante.stock ?? 0));
    const nuevo: CartItem = {
      id: variante.id,
      productoId: producto.id,
      sku: variante.sku,
      nombre: producto.nombre,
      precio: Number(variante.precioTotal ?? producto.precioBase),
      cantidad: 0,
      imagen: variante.imagenUrl || producto.imagenUrl,
      talla: variante.talla,
      color: variante.color,
      marca: variante.marca,
      stockMaximo: stock,
    };
    const lista = [...this.items()];
    const clave = this.claveDe(nuevo);
    const indice = lista.findIndex((i) => this.claveDe(i) === clave);
    const actual = indice >= 0 ? lista[indice].cantidad : 0;

    if (stock <= 0 || actual >= stock) {
      this.toast.error(`No hay más stock de ${producto.nombre} en talla ${variante.talla}.`);
      return false;
    }
    const cantidadFinal = Math.min(stock, actual + Math.max(1, cantidad));
    if (indice >= 0) {
      lista[indice] = { ...lista[indice], cantidad: cantidadFinal, stockMaximo: stock };
    } else {
      lista.push({ ...nuevo, cantidad: cantidadFinal });
    }
    this.guardarItems(lista);
    this.toast.exito(`${producto.nombre} (${variante.talla} · ${variante.color}) se agregó a tu bolsa`, {
      accion: { texto: 'Ver bolsa', ejecutar: () => this.abrir() },
    });
    return true;
  }

  /** Cambia la cantidad de un ítem (respeta stock; 0 lo elimina). */
  actualizarCantidad(clave: string, cantidad: number): void {
    const lista = this.items();
    const item = lista.find((i) => this.claveDe(i) === clave);
    if (!item) return;
    if (cantidad <= 0) {
      this.eliminar(clave);
      return;
    }
    const maximo = item.stockMaximo && item.stockMaximo > 0 ? item.stockMaximo : 99;
    if (cantidad > maximo) {
      this.toast.info(`Solo quedan ${maximo} unidades disponibles.`);
    }
    const nueva = Math.min(cantidad, maximo);
    this.guardarItems(lista.map((i) => (this.claveDe(i) === clave ? { ...i, cantidad: nueva } : i)));
  }

  incrementar(clave: string): void {
    const item = this.items().find((i) => this.claveDe(i) === clave);
    if (item) this.actualizarCantidad(clave, item.cantidad + 1);
  }

  decrementar(clave: string): void {
    const item = this.items().find((i) => this.claveDe(i) === clave);
    if (item && item.cantidad > 1) this.actualizarCantidad(clave, item.cantidad - 1);
  }

  eliminar(clave: string): void {
    const item = this.items().find((i) => this.claveDe(i) === clave);
    if (!item) return;
    this.guardarItems(this.items().filter((i) => this.claveDe(i) !== clave));
    this.toast.info(`${item.nombre} se quitó de tu bolsa`);
  }

  /** Vacía la bolsa (también se usa tras un pago exitoso). */
  vaciar(): void {
    this.guardarItems([]);
    this.quitarCupon();
  }

  /**
   * Agrega los ítems de un pedido anterior ("Volver a comprar" en Mis pedidos).
   * Solo los que aún tienen variante (`varianteId`), que es lo que el checkout necesita.
   * Devuelve cuántas prendas se agregaron.
   */
  agregarDesdePedido(items: PedidoItem[]): number {
    const lista = [...this.items()];
    const vendibles = items.filter((i) => i.varianteId != null && i.cantidad > 0);
    for (const item of vendibles) {
      const indice = lista.findIndex(
        (i) => i.id === item.varianteId || (!!item.sku && i.sku === item.sku),
      );
      if (indice >= 0) {
        const maximo = lista[indice].stockMaximo || 20;
        lista[indice] = { ...lista[indice], cantidad: Math.min(maximo, lista[indice].cantidad + item.cantidad) };
      } else {
        lista.push({
          id: item.varianteId ?? undefined,
          productoId: item.productoId ?? undefined,
          sku: item.sku ?? undefined,
          nombre: item.nombre,
          precio: Number(item.precio),
          cantidad: item.cantidad,
          imagen: item.imagen ?? '',
          talla: item.talla ?? undefined,
          color: item.color ?? undefined,
          // El stock real lo confirma la cotización en /pago.
          stockMaximo: 20,
        });
      }
    }
    const n = vendibles.length;
    if (!n) {
      this.toast.error('Las prendas de este pedido ya no están disponibles.');
      return 0;
    }
    this.guardarItems(lista);
    this.toast.exito(`${n} prenda${n === 1 ? '' : 's'} de tu pedido anterior se agregaron a la bolsa`);
    this.abrir();
    return n;
  }

  // ---------- Panel lateral ----------
  abrir(): void {
    this.abierta.set(true);
  }

  cerrar(): void {
    this.abierta.set(false);
  }

  alternar(): void {
    this.abierta.update((v) => !v);
  }

  // ---------- Cupón ----------

  /** Valida y aplica un cupón con `GET /api/cupones/validar`. Nunca emite error. */
  aplicarCupon(codigo: string): Observable<ValidacionCupon> {
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) return of({ valido: false, mensaje: 'Ingresa un código de cupón.' });
    return this.validarCupon(limpio, this.importeProductos()).pipe(
      tap((res) => {
        if (res.valido) {
          this.cupon.set({
            codigo: res.codigo ?? limpio,
            porcentajeDescuento: Number(res.porcentajeDescuento ?? 0),
          });
          this.guardarExtras();
        }
      }),
    );
  }

  quitarCupon(): void {
    this.cupon.set(null);
    this.guardarExtras();
  }

  // ---------- Envío ----------

  /**
   * Estima el envío con `GET /api/envio/calcular` y lo guarda.
   * Se pide la tarifa base de la zona (subtotal 0) y el envío gratis se aplica
   * localmente con `envioGratisDesde`, así el costo se actualiza solo cuando
   * cambia la bolsa.
   */
  estimarEnvio(distrito: string): Observable<EnvioEstimado> {
    const params = new HttpParams().set('distrito', distrito.trim() || 'Lima').set('subtotal', '0');
    return this.http.get<EnvioEstimado>(this.config.apiUrl('/envio/calcular'), { params }).pipe(
      map((res) => ({
        ...res,
        costoEnvio: Number(res.costoEnvio),
        envioGratisDesde: Number(res.envioGratisDesde ?? ENVIO_GRATIS_DESDE),
      })),
      tap((envio) => {
        this.envio.set(envio);
        this.guardarExtras();
      }),
    );
  }

  quitarEnvio(): void {
    this.envio.set(null);
    this.guardarExtras();
  }

  // ---------- Internos ----------

  private validarCupon(codigo: string, subtotal: number): Observable<ValidacionCupon> {
    const params = new HttpParams().set('codigo', codigo).set('subtotal', String(subtotal));
    return this.http.get<ValidacionCupon>(this.config.apiUrl('/cupones/validar'), { params }).pipe(
      catchError((err: HttpErrorResponse) =>
        of<ValidacionCupon>({
          valido: false,
          mensaje: err.error?.mensaje ?? 'No pudimos validar el cupón. Inténtalo de nuevo.',
        }),
      ),
    );
  }

  /** Si la bolsa cambia con un cupón aplicado, se vuelve a validar (monto mínimo, etc.). */
  private programarRevalidacionCupon(): void {
    const cupon = this.cupon();
    if (!cupon) return;
    clearTimeout(this.revalidacion);
    this.revalidacion = setTimeout(() => {
      if (this.estaVacia()) {
        this.quitarCupon();
        return;
      }
      this.validarCupon(cupon.codigo, this.importeProductos()).subscribe((res) => {
        if (!res.valido && this.cupon()?.codigo === cupon.codigo) {
          this.quitarCupon();
          this.toast.info(`Se quitó el cupón ${cupon.codigo}: ${res.mensaje ?? 'ya no aplica.'}`);
        }
      });
    }, 500);
  }

  private guardarItems(lista: CartItem[]): void {
    this.items.set(lista);
    this.escribir(this.STORAGE_KEY, lista);
    this.programarRevalidacionCupon();
  }

  private guardarExtras(): void {
    this.escribir<ExtrasGuardados>(this.EXTRAS_KEY, { cupon: this.cupon(), envio: this.envio() });
  }

  private leerExtras(): ExtrasGuardados {
    return this.leer<ExtrasGuardados>(this.EXTRAS_KEY, {});
  }

  private leer<T>(clave: string, porDefecto: T): T {
    try {
      const raw = localStorage.getItem(clave);
      if (!raw) return porDefecto;
      const parsed = JSON.parse(raw);
      return Array.isArray(porDefecto) && !Array.isArray(parsed) ? porDefecto : (parsed ?? porDefecto);
    } catch {
      return porDefecto;
    }
  }

  private escribir<T>(clave: string, valor: T): void {
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
    } catch {
      // localStorage lleno o bloqueado: la bolsa sigue funcionando en memoria.
    }
  }
}

function esItemValido(i: CartItem): boolean {
  return !!i && typeof i.nombre === 'string' && Number(i.cantidad) > 0 && Number.isFinite(Number(i.precio));
}
