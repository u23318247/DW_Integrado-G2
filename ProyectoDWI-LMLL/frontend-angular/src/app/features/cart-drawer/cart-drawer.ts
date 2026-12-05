import { Component, DestroyRef, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { CartItem } from '../../models';
import { CartService } from '../../services/cart.service';
import { ScrollLockService } from '../../services/scroll-lock.service';
import {
  EmptyStateComponent,
  FocusTrapDirective,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  PriceComponent,
  QuantityStepperComponent,
} from '../../shared/ui';

/**
 * Bolsa lateral global. Fuera de pantalla e `inert` mientras está cerrada.
 * Se cierra con Escape, con el overlay, con el botón X y al navegar.
 */
@Component({
  selector: 'app-cart-drawer',
  imports: [
    RouterLink,
    PriceComponent,
    QuantityStepperComponent,
    EmptyStateComponent,
    FocusTrapDirective,
    ImgFallbackDirective,
  ],
  templateUrl: './cart-drawer.html',
  styleUrl: './cart-drawer.scss',
  host: { '(document:keydown.escape)': 'cart.abierta() && cart.cerrar()' },
})
export class CartDrawer {
  protected readonly cart = inject(CartService);
  private readonly router = inject(Router);
  private readonly scrollLock = inject(ScrollLockService);
  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationStart),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe(() => this.cart.cerrar());

    effect(() => {
      if (this.cart.abierta()) this.scrollLock.bloquear('bolsa');
      else this.scrollLock.liberar('bolsa');
    });
  }

  protected clave(item: CartItem): string {
    return this.cart.claveDe(item);
  }

  protected progresoEnvio(): number {
    const meta = this.cart.envioGratisDesde();
    const avance = this.cart.importeProductos() - this.cart.descuento();
    return Math.min(100, Math.round((avance / meta) * 100));
  }
}
