import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Producto } from '../../models';
import { CatalogoService } from '../../services/catalogo.service';
import { CategoriaService } from '../../services/categoria.service';
import { ScrollLockService } from '../../services/scroll-lock.service';
import { WishlistService } from '../../services/wishlist.service';
import {
  aQueryParams,
  contarFiltrosActivos,
  filtrarProductos,
  FiltrosCatalogo,
  GENEROS,
  leerFiltros,
  ORDENES,
  OrdenCatalogo,
  ordenarProductos,
  paginar,
  RANGOS_PRECIO,
  slugify,
} from '../../shared/utils';
import {
  EmptyStateComponent,
  FocusTrapDirective,
  PaginationComponent,
  ProductCardComponent,
  ProductCardSkeletonComponent,
} from '../../shared/ui';
import { ProductModal } from '../product-modal/product-modal';

interface ChipFiltro {
  etiqueta: string;
  quitar: Partial<FiltrosCatalogo>;
}

/**
 * Catálogo con filtros sincronizados con la URL:
 *   /productos?categoria=&genero=&q=&min=&max=&orden=&pagina=&disponible=1&favoritos=1
 * Los filtros se aplican en el cliente sobre `GET /api/productos` (catálogo cacheado).
 */
@Component({
  selector: 'app-productos',
  imports: [
    RouterLink,
    ProductCardComponent,
    ProductCardSkeletonComponent,
    PaginationComponent,
    EmptyStateComponent,
    FocusTrapDirective,
    ProductModal,
  ],
  templateUrl: './productos.html',
  styleUrl: './productos.scss',
  host: { '(document:keydown.escape)': 'filtrosAbiertos.set(false)' },
})
export class ProductosComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalogo = inject(CatalogoService);
  private readonly categoriaService = inject(CategoriaService);
  private readonly wishlist = inject(WishlistService);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly resultados = viewChild<ElementRef<HTMLElement>>('resultados');

  protected readonly generos = GENEROS;
  protected readonly ordenes = ORDENES;
  protected readonly rangos = RANGOS_PRECIO;
  protected readonly esqueletos = Array.from({ length: 9 });

  protected readonly filtros = toSignal(this.route.queryParams.pipe(map(leerFiltros)), {
    initialValue: leerFiltros(this.route.snapshot.queryParams),
  });
  protected readonly categorias = this.categoriaService.categorias;
  protected readonly cargando = computed(() => this.catalogo.cargando() && !this.catalogo.productos().length);
  protected readonly error = this.catalogo.error;
  protected readonly totalFavoritos = this.wishlist.total;

  protected readonly filtrosAbiertos = signal(false);
  protected readonly esEscritorio = signal(true);
  protected readonly vistaRapida = signal<Producto | null>(null);
  protected readonly textoBusqueda = signal('');
  protected readonly precioMin = signal<string>('');
  protected readonly precioMax = signal<string>('');

  private readonly filtrados = computed(() =>
    filtrarProductos(this.catalogo.productos(), this.filtros(), this.wishlist.idsSet()),
  );
  protected readonly pagina = computed(() =>
    paginar(ordenarProductos(this.filtrados(), this.filtros().orden), this.filtros().pagina),
  );
  protected readonly cantidadFiltros = computed(() => contarFiltrosActivos(this.filtros()));

  /** Cantidad de productos por categoría con el resto de filtros aplicados. */
  protected readonly conteoCategorias = computed(() => {
    const base = { ...this.filtros(), categoria: '' };
    const lista = filtrarProductos(this.catalogo.productos(), base, this.wishlist.idsSet());
    const conteo = new Map<string, number>();
    for (const c of this.categorias()) {
      conteo.set(c.slug, lista.filter((p) => slugify(p.categoriaNombre ?? '') === c.slug).length);
    }
    return { total: lista.length, porSlug: conteo };
  });

  protected readonly categoriaActual = computed(() =>
    this.filtros().categoria ? this.categoriaService.buscarPorSlug(this.filtros().categoria) : undefined,
  );

  protected readonly titulo = computed(() => {
    const f = this.filtros();
    if (f.favoritos) return 'Tus favoritos';
    if (this.categoriaActual()) return this.categoriaActual()!.nombre;
    const genero = GENEROS.find((g) => g.valor === f.genero);
    if (genero) return genero.etiqueta;
    if (f.q) return `Resultados para "${f.q}"`;
    return 'Colección';
  });

  protected readonly descripcion = computed(() => {
    const f = this.filtros();
    if (f.favoritos) return 'Las prendas que guardaste con el corazón.';
    if (f.genero === 'hombre') return 'Prendas para él: incluye todo lo unisex de la colección.';
    if (f.genero === 'mujer') return 'Prendas para ella: incluye todo lo unisex de la colección.';
    if (f.genero === 'unisex') return 'Básicos y streetwear para todos.';
    return 'Streetwear peruano, básicos premium y accesorios con identidad.';
  });

  /** Chips de filtros activos (cada uno sabe cómo quitarse). */
  protected readonly chips = computed<ChipFiltro[]>(() => {
    const f = this.filtros();
    const chips: ChipFiltro[] = [];
    if (f.q) chips.push({ etiqueta: `"${f.q}"`, quitar: { q: '' } });
    if (f.categoria) chips.push({ etiqueta: this.categoriaActual()?.nombre ?? f.categoria, quitar: { categoria: '' } });
    const genero = GENEROS.find((g) => g.valor === f.genero);
    if (genero) chips.push({ etiqueta: genero.etiqueta, quitar: { genero: '' } });
    if (f.min !== null || f.max !== null) {
      const texto = f.min !== null && f.max !== null ? `S/ ${f.min} – S/ ${f.max}` : f.min !== null ? `Desde S/ ${f.min}` : `Hasta S/ ${f.max}`;
      chips.push({ etiqueta: texto, quitar: { min: null, max: null } });
    }
    if (f.disponible) chips.push({ etiqueta: 'Con stock', quitar: { disponible: false } });
    if (f.favoritos) chips.push({ etiqueta: 'Favoritos', quitar: { favoritos: false } });
    return chips;
  });

  constructor() {
    this.catalogo.cargarProductos().subscribe({ error: () => undefined });
    this.categoriaService.cargarCategorias().subscribe();

    // Sincroniza los campos de texto con la URL (p. ej. al buscar desde el header).
    effect(() => {
      const f = this.filtros();
      this.textoBusqueda.set(f.q);
      this.precioMin.set(f.min === null ? '' : String(f.min));
      this.precioMax.set(f.max === null ? '' : String(f.max));
    });

    // En móvil el panel de filtros es un panel lateral.
    const consulta = matchMedia('(min-width: 992px)');
    const actualizar = () => {
      this.esEscritorio.set(consulta.matches);
      if (consulta.matches) this.filtrosAbiertos.set(false);
    };
    actualizar();
    consulta.addEventListener('change', actualizar);
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      consulta.removeEventListener('change', actualizar);
      this.scrollLock.liberar('filtros');
    });

    effect(() => {
      if (this.filtrosAbiertos()) this.scrollLock.bloquear('filtros');
      else this.scrollLock.liberar('filtros');
    });
  }

  /** Aplica cambios de filtros en la URL. Cualquier cambio (salvo la página) vuelve a la página 1. */
  protected aplicar(cambios: Partial<FiltrosCatalogo>): void {
    const conPagina = 'pagina' in cambios ? cambios : { ...cambios, pagina: 1 };
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: aQueryParams(conPagina),
      queryParamsHandling: 'merge',
    });
  }

  protected limpiarFiltros(): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected buscar(evento: Event): void {
    evento.preventDefault();
    this.aplicar({ q: this.textoBusqueda().trim() });
  }

  protected ordenar(valor: string): void {
    this.aplicar({ orden: valor as OrdenCatalogo });
  }

  protected elegirRango(min: number | null, max: number | null): void {
    this.aplicar({ min, max });
  }

  protected aplicarPrecioPersonalizado(evento: Event): void {
    evento.preventDefault();
    const min = this.precioMin() === '' ? null : Math.max(0, Number(this.precioMin()));
    const max = this.precioMax() === '' ? null : Math.max(0, Number(this.precioMax()));
    if (min !== null && max !== null && min > max) {
      this.aplicar({ min: max, max: min });
    } else {
      this.aplicar({ min, max });
    }
  }

  protected rangoActivo(min: number | null, max: number | null): boolean {
    return this.filtros().min === min && this.filtros().max === max;
  }

  protected irAPagina(pagina: number): void {
    this.aplicar({ pagina });
    this.resultados()?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  protected reintentar(): void {
    this.catalogo.cargarProductos(true).subscribe({ error: () => undefined });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}
