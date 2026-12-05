import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartItem } from '../../models';
import { CartService } from '../../services/cart.service';
import { CatalogoService } from '../../services/catalogo.service';
import { ToastService } from '../../services/toast.service';
import { estaDisponible } from '../../shared/utils';
import {
  EmptyStateComponent,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  PriceComponent,
  ProductCardComponent,
  QuantityStepperComponent,
} from '../../shared/ui';

/** Distritos sugeridos para estimar el envío (el backend calcula la tarifa). */
const DISTRITOS = [
  'Miraflores', 'San Isidro', 'Santiago de Surco', 'San Borja', 'La Molina', 'Barranco', 'Jesús María',
  'Lince', 'Magdalena del Mar', 'Pueblo Libre', 'San Miguel', 'Los Olivos', 'Cercado de Lima',
  'Callao', 'Bellavista', 'La Perla', 'Arequipa', 'Cusco', 'Trujillo', 'Piura', 'Chiclayo', 'Huancayo',
];

/**
 * Bolsa de compras completa: cantidades, cupón (/api/cupones/validar),
 * estimado de envío (/api/envio/calcular), totales y paso a /pago.
 */
@Component({
  selector: 'app-carrito',
  imports: [
    RouterLink,
    PriceComponent,
    QuantityStepperComponent,
    EmptyStateComponent,
    ProductCardComponent,
    ImgFallbackDirective,
  ],
  templateUrl: './carrito.html',
  styleUrl: './carrito.scss',
})
export class CarritoComponent {
  protected readonly cart = inject(CartService);
  private readonly catalogo = inject(CatalogoService);
  private readonly toast = inject(ToastService);

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly distritos = DISTRITOS;

  protected readonly codigoCupon = signal('');
  protected readonly validandoCupon = signal(false);
  protected readonly mensajeCupon = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);

  protected readonly distrito = signal(this.cart.envio()?.distrito ?? '');
  protected readonly calculandoEnvio = signal(false);
  protected readonly errorEnvio = signal('');

  protected readonly confirmandoVaciar = signal(false);

  protected readonly progresoEnvio = computed(() => {
    const avance = this.cart.importeProductos() - this.cart.descuento();
    return Math.min(100, Math.round((avance / this.cart.envioGratisDesde()) * 100));
  });

  /** Sugerencias: productos disponibles que no están en la bolsa. */
  protected readonly sugeridos = computed(() => {
    const enBolsa = new Set(this.cart.items().map((i) => i.productoId));
    return this.catalogo
      .productos()
      .filter((p) => estaDisponible(p) && !enBolsa.has(p.id))
      .slice(0, 4);
  });

  constructor() {
    this.catalogo.cargarProductos().subscribe({ error: () => undefined });
  }

  protected clave(item: CartItem): string {
    return this.cart.claveDe(item);
  }

  protected aplicarCupon(evento: Event): void {
    evento.preventDefault();
    this.validandoCupon.set(true);
    this.mensajeCupon.set(null);
    this.cart.aplicarCupon(this.codigoCupon()).subscribe((res) => {
      this.validandoCupon.set(false);
      if (res.valido) {
        this.codigoCupon.set('');
        this.mensajeCupon.set({ tipo: 'ok', texto: `Cupón aplicado: ${res.porcentajeDescuento}% de descuento.` });
      } else {
        this.mensajeCupon.set({ tipo: 'error', texto: res.mensaje ?? 'El cupón no es válido.' });
      }
    });
  }

  protected quitarCupon(): void {
    this.cart.quitarCupon();
    this.mensajeCupon.set(null);
  }

  protected calcularEnvio(evento: Event): void {
    evento.preventDefault();
    if (!this.distrito().trim()) {
      this.errorEnvio.set('Escribe tu distrito o ciudad.');
      return;
    }
    this.errorEnvio.set('');
    this.calculandoEnvio.set(true);
    this.cart.estimarEnvio(this.distrito()).subscribe({
      next: () => this.calculandoEnvio.set(false),
      error: () => {
        this.calculandoEnvio.set(false);
        this.errorEnvio.set('No pudimos calcular el envío. Inténtalo de nuevo.');
      },
    });
  }

  protected vaciar(): void {
    this.cart.vaciar();
    this.confirmandoVaciar.set(false);
    this.toast.info('Vaciaste tu bolsa');
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}
