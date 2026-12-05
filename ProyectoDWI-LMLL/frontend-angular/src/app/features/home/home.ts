import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Producto } from '../../models';
import { CartService } from '../../services/cart.service';
import { CatalogoService } from '../../services/catalogo.service';
import { CategoriaService } from '../../services/categoria.service';
import { estaDisponible, slugify } from '../../shared/utils';
import {
  EmptyStateComponent,
  ImgFallbackDirective,
  ProductCardComponent,
  ProductCardSkeletonComponent,
} from '../../shared/ui';
import { HeroBanner } from '../hero-banner/hero-banner';
import { ProductModal } from '../product-modal/product-modal';
import { SummaryPanel } from '../summary-panel/summary-panel';

interface CategoriaDestacada {
  nombre: string;
  slug: string;
  imagen: string;
  cantidad: number;
}

@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    HeroBanner,
    SummaryPanel,
    ProductModal,
    ProductCardComponent,
    ProductCardSkeletonComponent,
    EmptyStateComponent,
    ImgFallbackDirective,
  ],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomeComponent implements OnInit {
  private readonly catalogo = inject(CatalogoService);
  private readonly categoriaService = inject(CategoriaService);
  protected readonly cart = inject(CartService);

  protected readonly productos = this.catalogo.productos;
  protected readonly cargando = computed(() => this.catalogo.cargando() && !this.productos().length);
  protected readonly error = this.catalogo.error;
  protected readonly vistaRapida = signal<Producto | null>(null);
  protected readonly esqueletos = Array.from({ length: 8 });

  protected readonly beneficios = [
    { icono: 'truck', titulo: 'Envío gratis', texto: 'En compras desde S/ 299 a todo el Perú' },
    { icono: 'arrow-repeat', titulo: 'Cambios fáciles', texto: '30 días para cambiar de talla sin costo' },
    { icono: 'shield-check', titulo: 'Pago seguro', texto: 'Tarjeta, Yape o Plin con protección total' },
    { icono: 'patch-check', titulo: 'Algodón peruano', texto: 'Prendas diseñadas y confeccionadas en Lima' },
  ];

  /** Novedades: los últimos productos disponibles. */
  protected readonly novedades = computed(() =>
    [...this.productos()]
      .filter(estaDisponible)
      .sort((a, b) => (b.id ?? 0) - (a.id ?? 0))
      .slice(0, 8),
  );

  /** Categorías con foto real de su primer producto, ordenadas por cantidad. */
  protected readonly categoriasDestacadas = computed<CategoriaDestacada[]>(() => {
    const mapa = new Map<string, CategoriaDestacada>();
    for (const p of this.productos()) {
      if (!p.categoriaNombre) continue;
      const slug = slugify(p.categoriaNombre);
      const actual = mapa.get(slug);
      if (actual) actual.cantidad++;
      else mapa.set(slug, { nombre: p.categoriaNombre, slug, imagen: p.imagenUrl, cantidad: 1 });
    }
    return [...mapa.values()].sort((a, b) => b.cantidad - a.cantidad).slice(0, 6);
  });

  protected readonly totalDisponibles = computed(() => this.productos().filter(estaDisponible).length);
  protected readonly totalCategorias = computed(
    () => this.categoriaService.categorias().length || this.categoriasDestacadas().length,
  );

  ngOnInit(): void {
    this.cargar();
    this.categoriaService.cargarCategorias().subscribe();
  }

  protected cargar(forzar = false): void {
    this.catalogo.cargarProductos(forzar).subscribe({ error: () => undefined });
  }
}
