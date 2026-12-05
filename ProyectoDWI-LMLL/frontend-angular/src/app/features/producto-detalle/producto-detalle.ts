import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { Producto, Resena, ResumenResenas } from '../../models';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { CatalogoService } from '../../services/catalogo.service';
import { ConfigService } from '../../services/config.service';
import { ToastService } from '../../services/toast.service';
import { WishlistService } from '../../services/wishlist.service';
import {
  buscarVariante,
  descripcionDe,
  estaDisponible,
  imagenesDe,
  normalizarTalla,
  seleccionInicial,
  slugify,
  tallasDe,
} from '../../shared/utils';
import {
  EmptyStateComponent,
  IMAGEN_PRODUCTO_RESPALDO,
  ImgFallbackDirective,
  PriceComponent,
  ProductCardComponent,
  QuantityStepperComponent,
  RatingComponent,
  VariantPickerComponent,
} from '../../shared/ui';
import { ProductModal } from '../product-modal/product-modal';

type Estado = 'cargando' | 'listo' | 'no-encontrado' | 'error';

interface RecomendacionTalla {
  tallaRecomendada: string;
  confianzaPorcentaje: number;
  ajusteNota: string;
  mensaje: string;
}

const RESENAS_VACIAS: ResumenResenas = { productoId: 0, total: 0, promedio: 0, resenas: [] };

/**
 * Detalle de producto: galería, precio (PEN + equivalente USD), color/talla
 * según variantes con stock, cantidad, bolsa, favorito, asesor de tallas,
 * reseñas (GET/POST /api/resenas) y "Completa tu look" (/api/recomendaciones).
 */
@Component({
  selector: 'app-producto-detalle',
  imports: [
    RouterLink,
    FormsModule,
    DecimalPipe,
    PriceComponent,
    QuantityStepperComponent,
    VariantPickerComponent,
    RatingComponent,
    ProductCardComponent,
    EmptyStateComponent,
    ProductModal,
    ImgFallbackDirective,
  ],
  templateUrl: './producto-detalle.html',
  styleUrl: './producto-detalle.scss',
})
export class ProductoDetalleComponent {
  private readonly catalogo = inject(CatalogoService);
  private readonly cart = inject(CartService);
  private readonly wishlist = inject(WishlistService);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private readonly title = inject(Title);

  /** Parámetro `:id` de la ruta (withComponentInputBinding). */
  readonly id = input.required<string>();

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly estado = signal<Estado>('cargando');
  protected readonly producto = signal<Producto | null>(null);
  protected readonly color = signal('');
  protected readonly talla = signal('');
  protected readonly cantidad = signal(1);
  protected readonly imagenActiva = signal(0);
  protected readonly resenas = signal<ResumenResenas>(RESENAS_VACIAS);
  protected readonly recomendados = signal<Producto[]>([]);
  protected readonly vistaRapida = signal<Producto | null>(null);

  // ---- Derivados ----
  protected readonly variante = computed(() => {
    const p = this.producto();
    return p ? buscarVariante(p, this.color(), this.talla()) : undefined;
  });
  protected readonly stock = computed(() => this.variante()?.stock ?? 0);
  protected readonly disponible = computed(() => {
    const p = this.producto();
    return !!p && estaDisponible(p);
  });
  protected readonly precio = computed(() => this.variante()?.precioTotal ?? this.producto()?.precioBase ?? 0);
  protected readonly imagenes = computed(() => {
    const p = this.producto();
    return p ? imagenesDe(p) : [];
  });
  protected readonly descripcion = computed(() => {
    const p = this.producto();
    return p ? descripcionDe(p) : '';
  });
  protected readonly marcas = computed(() => [
    ...new Set((this.producto()?.variantes ?? []).map((v) => v.marca).filter(Boolean)),
  ]);
  protected readonly esFavorito = computed(() => this.wishlist.esFavorito(this.producto()?.id));
  protected readonly categoriaSlug = computed(() => slugify(this.producto()?.categoriaNombre ?? ''));
  /** El asesor de tallas solo aplica a ropa con tallas S/M/L… */
  protected readonly usaTallasLetra = computed(() => {
    const p = this.producto();
    return !!p && tallasDe(p).some((t) => ['S', 'M', 'L', 'XL'].includes(normalizarTalla(t)));
  });

  // ---- Reseña nueva ----
  protected readonly autorResena = signal('');
  protected readonly calificacionResena = signal(5);
  protected readonly comentarioResena = signal('');
  protected readonly enviandoResena = signal(false);
  protected readonly errorResena = signal('');

  // ---- Asesor de tallas (/api/tallas/recomendar) ----
  protected readonly altura = signal<number | null>(null);
  protected readonly peso = signal<number | null>(null);
  protected readonly corte = signal<'SLIM' | 'REGULAR' | 'OVERSIZE'>('REGULAR');
  protected readonly recomendacionTalla = signal<RecomendacionTalla | null>(null);
  protected readonly errorTalla = signal('');

  constructor() {
    toObservable(this.id)
      .pipe(
        map((id) => Number(id)),
        tap(() => {
          this.estado.set('cargando');
          this.producto.set(null);
          this.resenas.set(RESENAS_VACIAS);
          this.recomendados.set([]);
          this.recomendacionTalla.set(null);
        }),
        switchMap((id) =>
          Number.isInteger(id) && id > 0
            ? this.catalogo.obtenerProducto(id).pipe(
                catchError((err: HttpErrorResponse) => of(err.status === 404 || err.status === 400 ? 'no-encontrado' : 'error')),
              )
            : of('no-encontrado' as const),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        if (typeof res === 'string') {
          this.estado.set(res as Estado);
          this.title.setTitle('Producto no encontrado | La Moda te Llama');
          return;
        }
        this.mostrarProducto(res);
      });

    // La cantidad nunca supera el stock de la variante elegida.
    effect(() => {
      const maximo = this.stock();
      if (maximo > 0 && this.cantidad() > maximo) this.cantidad.set(maximo);
    });
  }

  private mostrarProducto(p: Producto): void {
    this.producto.set(p);
    const inicial = seleccionInicial(p);
    this.color.set(inicial.color);
    this.talla.set(inicial.talla);
    this.cantidad.set(1);
    this.imagenActiva.set(0);
    this.estado.set('listo');
    this.title.setTitle(`${p.nombre} | La Moda te Llama`);
    this.autorResena.set(this.auth.currentUser()?.nombre ?? '');

    if (p.id === undefined) return;
    this.catalogo.resenas(p.id).subscribe((r) => this.resenas.set(r));
    this.catalogo.recomendaciones(p.id).subscribe((lista) => {
      if (lista.length) {
        this.recomendados.set(lista);
      } else {
        // Respaldo: otros productos de la misma categoría.
        this.catalogo.cargarProductos().subscribe({
          next: (todos) =>
            this.recomendados.set(
              todos.filter((x) => x.id !== p.id && x.categoriaId === p.categoriaId && estaDisponible(x)).slice(0, 4),
            ),
          error: () => undefined,
        });
      }
    });
  }

  protected agregarABolsa(): void {
    const p = this.producto();
    const v = this.variante();
    if (!p || !v) {
      this.toast.error('Elige un color y una talla disponibles.');
      return;
    }
    this.cart.agregar(p, v, this.cantidad());
  }

  protected alternarFavorito(): void {
    const p = this.producto();
    if (p?.id === undefined) return;
    const agregado = this.wishlist.toggle(p.id);
    this.toast.info(agregado ? `${p.nombre} se guardó en tus favoritos` : `${p.nombre} se quitó de tus favoritos`);
  }

  // ---- Reseñas ----
  protected enviarResena(evento: Event): void {
    evento.preventDefault();
    const p = this.producto();
    const comentario = this.comentarioResena().trim();
    if (!p?.id) return;
    if (comentario.length < 5) {
      this.errorResena.set('Cuéntanos un poco más (mínimo 5 caracteres).');
      return;
    }
    this.errorResena.set('');
    this.enviandoResena.set(true);
    this.catalogo
      .crearResena({
        productoId: p.id,
        autor: this.autorResena().trim() || 'Cliente LMLL',
        calificacion: this.calificacionResena(),
        comentario,
      })
      .subscribe({
        next: (nueva: Resena) => {
          this.resenas.update((r) => {
            const resenas = [nueva, ...r.resenas];
            const promedio = resenas.reduce((acc, x) => acc + x.calificacion, 0) / resenas.length;
            return { ...r, resenas, total: resenas.length, promedio: Math.round(promedio * 10) / 10 };
          });
          this.comentarioResena.set('');
          this.calificacionResena.set(5);
          this.enviandoResena.set(false);
          this.toast.exito('¡Gracias! Tu reseña ya está publicada.');
        },
        error: (err: HttpErrorResponse) => {
          this.enviandoResena.set(false);
          this.errorResena.set(err.error?.error ?? 'No pudimos publicar tu reseña. Inténtalo de nuevo.');
        },
      });
  }

  protected fechaCorta(iso: string): string {
    const fecha = new Date(iso);
    return Number.isNaN(fecha.getTime())
      ? ''
      : fecha.toLocaleDateString('es-PE', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  // ---- Asesor de tallas ----
  protected calcularTalla(evento: Event): void {
    evento.preventDefault();
    const altura = Number(this.altura());
    const peso = Number(this.peso());
    if (!(altura >= 100 && altura <= 230) || !(peso >= 30 && peso <= 200)) {
      this.errorTalla.set('Ingresa una estatura entre 100 y 230 cm y un peso entre 30 y 200 kg.');
      return;
    }
    this.errorTalla.set('');
    const genero = (this.producto()?.genero ?? 'UNISEX').toUpperCase();
    this.http
      .post<RecomendacionTalla>(this.config.apiUrl('/tallas/recomendar'), {
        altura,
        peso,
        genero,
        corteDeseado: this.corte(),
      })
      .subscribe({
        next: (res) => {
          this.recomendacionTalla.set(res);
          const p = this.producto();
          const coincide = p && tallasDe(p).find((t) => normalizarTalla(t) === normalizarTalla(res.tallaRecomendada));
          if (coincide && p && buscarVariante(p, this.color(), coincide)) this.talla.set(coincide);
        },
        error: () => this.errorTalla.set('No pudimos calcular tu talla en este momento.'),
      });
  }

  protected numero(evento: Event): number | null {
    const valor = (evento.target as HTMLInputElement).value;
    return valor === '' ? null : Number(valor);
  }
}
