import { Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Producto } from '../../models';
import { CartService } from '../../services/cart.service';
import { ScrollLockService } from '../../services/scroll-lock.service';
import { ToastService } from '../../services/toast.service';
import { WishlistService } from '../../services/wishlist.service';
import {
  FocusTrapDirective,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  PriceComponent,
  QuantityStepperComponent,
  VariantPickerComponent,
} from '../../shared/ui';
import { buscarVariante, descripcionDe, estaDisponible, seleccionInicial } from '../../shared/utils';

/**
 * Vista rápida de un producto (modal). Misma lógica de variantes que el detalle.
 *   @if (productoVistaRapida(); as p) {
 *     <app-product-modal [producto]="p" (cerrar)="productoVistaRapida.set(null)" />
 *   }
 */
@Component({
  selector: 'app-product-modal',
  imports: [
    RouterLink,
    PriceComponent,
    QuantityStepperComponent,
    VariantPickerComponent,
    FocusTrapDirective,
    ImgFallbackDirective,
  ],
  templateUrl: './product-modal.html',
  styleUrl: './product-modal.scss',
  host: { '(document:keydown.escape)': 'cerrar.emit()' },
})
export class ProductModal implements OnInit, OnDestroy {
  private readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);
  private readonly toast = inject(ToastService);
  private readonly scrollLock = inject(ScrollLockService);

  readonly producto = input.required<Producto>();
  readonly cerrar = output<void>();

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly color = signal('');
  protected readonly talla = signal('');
  protected readonly cantidad = signal(1);

  protected readonly variante = computed(() => buscarVariante(this.producto(), this.color(), this.talla()));
  protected readonly stock = computed(() => this.variante()?.stock ?? 0);
  protected readonly disponible = computed(() => estaDisponible(this.producto()));
  protected readonly precio = computed(() => this.variante()?.precioTotal ?? this.producto().precioBase);
  protected readonly descripcion = computed(() => descripcionDe(this.producto()));
  protected readonly esFavorito = computed(() => this.wishlist.esFavorito(this.producto().id));

  ngOnInit(): void {
    const inicial = seleccionInicial(this.producto());
    this.color.set(inicial.color);
    this.talla.set(inicial.talla);
    this.scrollLock.bloquear('vista-rapida');
  }

  ngOnDestroy(): void {
    this.scrollLock.liberar('vista-rapida');
  }

  protected agregar(): void {
    const variante = this.variante();
    if (!variante) {
      this.toast.error('Elige un color y una talla disponibles.');
      return;
    }
    if (this.cart.agregar(this.producto(), variante, this.cantidad())) this.cerrar.emit();
  }

  protected alternarFavorito(): void {
    const id = this.producto().id;
    if (id === undefined) return;
    const agregado = this.wishlist.toggle(id);
    this.toast.info(agregado ? 'Guardado en tus favoritos' : 'Quitado de tus favoritos');
  }
}
