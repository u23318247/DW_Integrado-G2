import { Injectable, computed, signal, inject, PLATFORM_ID, afterNextRender } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CartItem } from '../models/cart.model';
import { Producto, ProductoDetalle } from '../models/producto.model';
import { PedidoItem } from '../models/payment';

@Injectable({
  providedIn: 'root'
})
export class CartService {
  private readonly STORAGE_KEY = 'carritoLlama';
  private platformId = inject(PLATFORM_ID);

  // Estado reactivo con Signals de Angular
  items = signal<CartItem[]>([]);
  isCartOpen = signal<boolean>(false);
  mensajeToast = signal<string | null>(null);

  // Computados automáticos
  totalItems = computed(() =>
    this.items().reduce((acc, item) => acc + item.cantidad, 0)
  );

  cantidadTotal = computed(() => this.totalItems());

  subtotal = computed(() =>
    this.items().reduce((acc, item) => acc + (item.precio * item.cantidad), 0)
  );

  igv = computed(() =>
    this.subtotal() * 0.18
  );

  total = computed(() =>
    this.subtotal() + this.igv()
  );

  constructor() {
    // Cargar del localStorage solo en browser
    if (isPlatformBrowser(this.platformId)) {
      this.items.set(this.cargarItemsDeStorage());
    }

    // Sincronizar con Thymeleaf después de que el DOM esté listo (solo browser)
    if (isPlatformBrowser(this.platformId)) {
      afterNextRender(() => {
        this.sincronizarConThymeleaf();
      });
    }
  }

  agregarProducto(producto: Producto, tallaSeleccionada?: string, colorSeleccionado?: string): void {
    const lista = [...this.items()];
    const talla = tallaSeleccionada || (producto.tallas && producto.tallas.length > 0 ? producto.tallas[0] : 'Estándar');
    const color = colorSeleccionado || (producto.colores && producto.colores.length > 0 ? producto.colores[0] : 'Negro');

    // Buscar variante que coincida con talla y color si existen
    let variante: ProductoDetalle | undefined;
    if (producto.variantes && producto.variantes.length > 0) {
      variante = producto.variantes.find(v => v.talla === talla && v.color === color)
              || producto.variantes.find(v => v.talla === talla)
              || producto.variantes.find(v => v.color === color)
              || producto.variantes[0];
    }

    const precioFinal = variante ? Number(variante.precioTotal) : Number(producto.precioBase);
    const sku = variante ? variante.sku : `PROD-${producto.id}-${talla}-${color}`;
    const marca = variante ? variante.marca : 'LMLL';
    const colorFinal = variante?.color || color;
    const stockMax = variante ? variante.stock : 99;

    const indexExistente = lista.findIndex(i =>
      (i.sku && i.sku === sku) || (i.productoId === producto.id && i.talla === talla && i.color === colorFinal)
    );

    if (indexExistente >= 0) {
      if (lista[indexExistente].cantidad < stockMax) {
        lista[indexExistente].cantidad += 1;
        this.mostrarToast(`Se agregó una unidad más de ${producto.nombre} (${talla} - ${colorFinal})`);
      } else {
        this.mostrarToast(`Stock máximo alcanzado para talla ${talla} (${colorFinal})`);
        return;
      }
    } else {
      lista.push({
        id: variante?.id,
        productoId: producto.id,
        sku: sku,
        nombre: producto.nombre,
        precio: precioFinal,
        cantidad: 1,
        imagen: producto.imagenUrl,
        talla: talla,
        color: colorFinal,
        marca: marca,
        stockMaximo: stockMax
      });
      this.mostrarToast(`¡${producto.nombre} (${talla} - ${colorFinal}) añadido a tu bolsa!`);
    }

    this.actualizarEstado(lista);
  }

  incrementar(index: number): void {
    const lista = [...this.items()];
    if (lista[index]) {
      const stock = lista[index].stockMaximo || 99;
      if (lista[index].cantidad < stock) {
        lista[index].cantidad += 1;
        this.actualizarEstado(lista);
      } else {
        this.mostrarToast(`No hay más stock disponible.`);
      }
    }
  }

  decrementar(index: number): void {
    const lista = [...this.items()];
    if (lista[index]) {
      if (lista[index].cantidad > 1) {
        lista[index].cantidad -= 1;
        this.actualizarEstado(lista);
      } else {
        this.eliminar(index);
      }
    }
  }

  eliminar(index: number): void {
    const lista = [...this.items()];
    if (lista[index]) {
      const nombre = lista[index].nombre;
      lista.splice(index, 1);
      this.actualizarEstado(lista);
      this.mostrarToast(`${nombre} eliminado de la bolsa`);
    }
  }

  vaciar(): void {
    this.actualizarEstado([]);
    this.mostrarToast('Bolsa de compras vaciada');
  }

  toggleCarrito(): void {
    this.isCartOpen.update(v => !v);
    this.sincronizarPanelThymeleaf(this.isCartOpen());
  }

  abrirCarrito(): void {
    this.isCartOpen.set(true);
    this.sincronizarPanelThymeleaf(true);
  }

  cerrarCarrito(): void {
    this.isCartOpen.set(false);
    this.sincronizarPanelThymeleaf(false);
  }

  private mostrarToast(mensaje: string): void {
    this.mensajeToast.set(mensaje);
    setTimeout(() => {
      if (this.mensajeToast() === mensaje) {
        this.mensajeToast.set(null);
      }
    }, 3000);
  }

  private actualizarEstado(nuevaLista: CartItem[]): void {
    this.items.set(nuevaLista);
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(nuevaLista));
      } catch (e) {
        console.warn('No se pudo guardar en localStorage:', e);
      }
      this.sincronizarConThymeleaf();
    }
  }

  private cargarItemsDeStorage(): CartItem[] {
    if (!isPlatformBrowser(this.platformId)) return [];
    
    try {
      const data = localStorage.getItem(this.STORAGE_KEY);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Error leyendo carrito de localStorage:', e);
    }
    return [];
  }

  private sincronizarConThymeleaf(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      const lista = this.items();
      const count = this.totalItems();

      // Actualizar badge del header Thymeleaf si está presente en el DOM
      const countSpan = document.getElementById('cart-count');
      if (countSpan) {
        countSpan.textContent = String(count);
        countSpan.style.display = count > 0 ? 'inline-flex' : 'none';
      }

      // Notificar evento para que script.js de Thymeleaf lo detecte
      window.dispatchEvent(new CustomEvent('carritoActualizado', { detail: lista }));
    } catch {
      // Entorno sin DOM puro
    }
  }

  private sincronizarPanelThymeleaf(abrir: boolean): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const panel = document.getElementById('carrito-panel');
    if (panel) {
      panel.style.right = abrir ? '0' : '-320px';
    }
  }

  /** Agrega items de un pedido anterior al carrito (reordenar) */
  agregarDesdePedido(items: PedidoItem[]): void {
    const lista = [...this.items()];
    let agregados = 0;

    items.forEach((item) => {
      const indexExistente = lista.findIndex(
        (i) => i.sku === item.sku || (i.productoId === item.productoId && i.talla === item.talla && i.color === item.color)
      );

      if (indexExistente >= 0) {
        lista[indexExistente].cantidad += item.cantidad;
      } else {
        lista.push({
          id: undefined,
          productoId: item.productoId,
          sku: item.sku,
          nombre: item.nombre,
          precio: item.precio,
          cantidad: item.cantidad,
          imagen: item.imagen,
          talla: item.talla,
          color: item.color,
          marca: 'LMLL',
          stockMaximo: 99,
        });
      }
      agregados++;
    });

    this.actualizarEstado(lista);
    this.mostrarToast(`${agregados} producto${agregados > 1 ? 's' : ''} agregado${agregados > 1 ? 's' : ''} desde tu pedido anterior`);
    this.abrirCarrito();
  }
}