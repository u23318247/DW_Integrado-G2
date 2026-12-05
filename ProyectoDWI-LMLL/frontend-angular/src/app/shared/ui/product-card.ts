import { ChangeDetectionStrategy, Component, booleanAttribute, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Producto } from '../../models';
import { ToastService } from '../../services/toast.service';
import { WishlistService } from '../../services/wishlist.service';
import {
  coloresDe,
  estaDisponible,
  obtenerHexColor,
  precioDesde,
  tienePreciosVariables,
} from '../utils';
import { PriceComponent } from './price';
import { IMAGEN_PRODUCTO_RESPALDO, ImgFallbackDirective } from './img-fallback.directive';

/**
 * Tarjeta de producto para grillas (home, catálogo, recomendaciones).
 *   <app-product-card [producto]="p" (vistaRapida)="abrirModal($event)" />
 * Muestra imagen 3:4 recortada, favorito, "Agotado", precio y colores.
 */
@Component({
  selector: 'app-product-card',
  imports: [RouterLink, PriceComponent, ImgFallbackDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = producto();
    <article class="lm-product-card" [class.is-agotado]="!disponible()">
      <a class="lm-product-card__media" [routerLink]="['/producto', p.id]" tabindex="-1" aria-hidden="true">
        <img class="lm-product-card__img" [src]="p.imagenUrl || respaldo" [alt]="p.nombre" width="600" height="800"
             [attr.loading]="prioridad() ? 'eager' : 'lazy'" appImgFallback />
      </a>

      <div class="lm-product-card__badges">
        @if (!disponible()) {
          <span class="lm-badge lm-badge--dark">Agotado</span>
        } @else if (etiqueta()) {
          <span class="lm-badge lm-badge--brand">{{ etiqueta() }}</span>
        }
      </div>

      <button type="button" class="lm-icon-btn lm-icon-btn--glass lm-icon-btn--sm lm-product-card__fav"
              [class.is-active]="esFavorito()" [attr.aria-pressed]="esFavorito()"
              [attr.aria-label]="(esFavorito() ? 'Quitar de favoritos: ' : 'Guardar en favoritos: ') + p.nombre"
              (click)="alternarFavorito()">
        <i class="bi" [class.bi-heart-fill]="esFavorito()" [class.bi-heart]="!esFavorito()" aria-hidden="true"></i>
      </button>

      @if (disponible() && conVistaRapida()) {
        <div class="lm-product-card__actions">
          <button type="button" class="lm-btn lm-btn--sm" (click)="vistaRapida.emit(p)"
                  [attr.aria-label]="'Vista rápida: ' + p.nombre">
            <i class="bi bi-plus-lg" aria-hidden="true"></i><span class="lm-btn__text">Vista rápida</span>
          </button>
        </div>
      }

      <div class="lm-product-card__body">
        <span class="lm-product-card__meta">{{ p.categoriaNombre || 'LMLL' }} · {{ p.genero }}</span>
        <h3 class="lm-product-card__title"><a [routerLink]="['/producto', p.id]">{{ p.nombre }}</a></h3>
        <div class="lm-product-card__footer">
          <app-price [monto]="precio()" tamano="sm" [desde]="precioVariable()" />
          @if (colores().length > 1) {
            <span class="lm-product-card__swatches" [attr.aria-label]="colores().length + ' colores disponibles'">
              @for (c of colores().slice(0, 4); track c) {
                <span class="lm-swatch lm-swatch--dot" [style.--swatch]="hex(c)" aria-hidden="true"></span>
              }
              @if (colores().length > 4) {
                <span aria-hidden="true">+{{ colores().length - 4 }}</span>
              }
            </span>
          }
        </div>
      </div>
    </article>
  `,
})
export class ProductCardComponent {
  private readonly wishlist = inject(WishlistService);
  private readonly toast = inject(ToastService);

  readonly producto = input.required<Producto>();
  /** Etiqueta opcional sobre la imagen ("Nuevo", "Top"). */
  readonly etiqueta = input('');
  /** Carga la imagen sin lazy-loading (primeras tarjetas visibles). */
  readonly prioridad = input(false, { transform: booleanAttribute });
  readonly conVistaRapida = input(true, { transform: booleanAttribute });
  readonly vistaRapida = output<Producto>();

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly disponible = computed(() => estaDisponible(this.producto()));
  protected readonly precio = computed(() => precioDesde(this.producto()));
  protected readonly precioVariable = computed(() => tienePreciosVariables(this.producto()));
  protected readonly colores = computed(() => coloresDe(this.producto()));
  protected readonly esFavorito = computed(() => this.wishlist.esFavorito(this.producto().id));

  protected hex(color: string): string {
    return obtenerHexColor(color);
  }

  protected alternarFavorito(): void {
    const p = this.producto();
    if (p.id === undefined) return;
    const agregado = this.wishlist.toggle(p.id);
    this.toast.info(agregado ? `${p.nombre} se guardó en tus favoritos` : `${p.nombre} se quitó de tus favoritos`);
  }
}

/** Esqueleto de carga con la misma forma que la tarjeta. */
@Component({
  selector: 'app-product-card-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="lm-product-card" aria-hidden="true">
      <span class="lm-skeleton lm-skeleton--media"></span>
      <div class="lm-product-card__body">
        <span class="lm-skeleton lm-skeleton--text" style="width: 45%"></span>
        <span class="lm-skeleton lm-skeleton--text" style="width: 85%"></span>
        <span class="lm-skeleton lm-skeleton--text" style="width: 30%"></span>
      </div>
    </div>
  `,
})
export class ProductCardSkeletonComponent {}
