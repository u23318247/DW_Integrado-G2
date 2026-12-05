import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NavigationEnd, Params, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { CatalogoService } from '../../services/catalogo.service';
import { CategoriaService } from '../../services/categoria.service';
import { ScrollLockService } from '../../services/scroll-lock.service';
import { ThemeService } from '../../services/theme.service';
import { WishlistService } from '../../services/wishlist.service';
import { Producto } from '../../models';
import { filtrarProductos, FILTROS_VACIOS, precioDesde } from '../utils';
import { FocusTrapDirective, IMAGEN_PRODUCTO_RESPALDO, ImgFallbackDirective, PriceComponent } from '../ui';

interface EnlaceNav {
  etiqueta: string;
  ruta: string;
  query?: Params;
  /** Valor del query param `genero` que lo marca como activo ('' = sin género). */
  genero?: string;
}

const AVISOS = [
  'Envío gratis en compras desde S/ 299',
  'Cambios de talla sin costo durante 30 días',
  'Paga con tarjeta, Yape o Plin · Compra 100 % segura',
  'Prendas en algodón peruano, diseñadas en Lima',
];

@Component({
  selector: 'app-header',
  imports: [RouterLink, PriceComponent, FocusTrapDirective, ImgFallbackDirective],
  templateUrl: './app-header.html',
  styleUrls: ['./app-header.scss', './app-header-menu.scss'],
  host: {
    '(document:keydown.escape)': 'alPresionarEscape()',
    '(document:click)': 'alHacerClicFuera($event)',
    '(window:scroll)': 'alHacerScroll()',
  },
})
export class AppHeader {
  protected readonly auth = inject(AuthService);
  protected readonly cart = inject(CartService);
  protected readonly wishlist = inject(WishlistService);
  protected readonly theme = inject(ThemeService);
  protected readonly categorias = inject(CategoriaService).categorias;
  private readonly categoriaService = inject(CategoriaService);
  private readonly catalogo = inject(CatalogoService);
  private readonly scrollLock = inject(ScrollLockService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly inputBusqueda = viewChild<ElementRef<HTMLInputElement>>('inputBusqueda');
  private readonly botonCuenta = viewChild<ElementRef<HTMLButtonElement>>('botonCuenta');

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly enlaces: EnlaceNav[] = [
    { etiqueta: 'Inicio', ruta: '/' },
    { etiqueta: 'Colección', ruta: '/productos', genero: '' },
    { etiqueta: 'Hombre', ruta: '/productos', query: { genero: 'hombre' }, genero: 'hombre' },
    { etiqueta: 'Mujer', ruta: '/productos', query: { genero: 'mujer' }, genero: 'mujer' },
    { etiqueta: 'Unisex', ruta: '/productos', query: { genero: 'unisex' }, genero: 'unisex' },
  ];

  // ---- Estado de la vista ----
  protected readonly aviso = signal(0);
  protected readonly avisos = AVISOS;
  protected readonly conScroll = signal(false);
  protected readonly menuAbierto = signal(false);
  protected readonly cuentaAbierta = signal(false);
  protected readonly buscadorAbierto = signal(false);
  private readonly urlActual = signal(this.router.url);

  // ---- Buscador predictivo ----
  protected readonly textoBusqueda = signal('');
  protected readonly sugerencias = signal<Producto[]>([]);
  protected readonly buscando = signal(false);
  protected readonly sugerenciaActiva = signal(-1);
  protected readonly mostrarSugerencias = signal(false);
  private temporizador?: ReturnType<typeof setTimeout>;

  protected readonly primerNombre = this.auth.primerNombre;

  /** `?volver=` para "Ingresar"/"Crear cuenta": regresa a la página actual (salvo inicio y /auth). */
  protected readonly volverParams = computed(() => {
    const url = this.urlActual();
    return url === '/' || url.startsWith('/auth/') ? null : { volver: url };
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(destroyRef),
      )
      .subscribe((e) => {
        this.urlActual.set(e.urlAfterRedirects);
        this.cerrarTodo();
      });

    // Categorías para el menú móvil.
    this.categoriaService.cargarCategorias().subscribe();

    // Rotación de avisos de la barra superior.
    const intervalo = setInterval(() => this.aviso.update((i) => (i + 1) % AVISOS.length), 5000);
    destroyRef.onDestroy(() => clearInterval(intervalo));

    effect(() => {
      if (this.menuAbierto()) this.scrollLock.bloquear('menu');
      else this.scrollLock.liberar('menu');
    });
  }

  /** Enlace activo según la ruta y el query param `genero`. */
  protected esActivo(enlace: EnlaceNav): boolean {
    const arbol = this.router.parseUrl(this.urlActual());
    const ruta = '/' + (arbol.root.children['primary']?.segments.map((s) => s.path).join('/') ?? '');
    if (enlace.ruta === '/') return ruta === '/';
    if (ruta !== enlace.ruta) return false;
    const genero = String(arbol.queryParams['genero'] ?? '');
    return genero === (enlace.genero ?? '');
  }

  // ---- Paneles ----
  protected alternarMenu(): void {
    this.menuAbierto.update((v) => !v);
  }

  protected alternarCuenta(): void {
    this.cuentaAbierta.update((v) => !v);
  }

  protected alternarBuscador(): void {
    this.buscadorAbierto.update((v) => !v);
    if (this.buscadorAbierto()) setTimeout(() => this.inputBusqueda()?.nativeElement.focus(), 30);
  }

  protected cerrarTodo(): void {
    this.menuAbierto.set(false);
    this.cuentaAbierta.set(false);
    this.mostrarSugerencias.set(false);
    this.buscadorAbierto.set(false);
  }

  /** Escape cierra cualquier panel del header y devuelve el foco al menú de cuenta si estaba abierto. */
  protected alPresionarEscape(): void {
    const habiaCuenta = this.cuentaAbierta();
    this.cerrarTodo();
    if (habiaCuenta) this.botonCuenta()?.nativeElement.focus();
  }

  protected alHacerClicFuera(evento: MouseEvent): void {
    const objetivo = evento.target as Node | null;
    if (!objetivo) return;
    const cuenta = this.host.nativeElement.querySelector('.lm-account');
    if (this.cuentaAbierta() && cuenta && !cuenta.contains(objetivo)) this.cuentaAbierta.set(false);
    const buscador = this.host.nativeElement.querySelector('.lm-search');
    if (this.mostrarSugerencias() && buscador && !buscador.contains(objetivo)) this.mostrarSugerencias.set(false);
  }

  protected alHacerScroll(): void {
    this.conScroll.set(window.scrollY > 8);
  }

  // ---- Buscador ----
  protected alEscribir(valor: string): void {
    this.textoBusqueda.set(valor);
    this.sugerenciaActiva.set(-1);
    clearTimeout(this.temporizador);
    const texto = valor.trim();
    if (texto.length < 2) {
      this.sugerencias.set([]);
      this.mostrarSugerencias.set(false);
      return;
    }
    this.buscando.set(true);
    this.temporizador = setTimeout(() => {
      // Si el catálogo ya está en memoria se filtra localmente (instantáneo).
      if (this.catalogo.cargado()) {
        const lista = filtrarProductos(this.catalogo.productos(), { ...FILTROS_VACIOS, q: texto });
        this.mostrarResultados(lista.slice(0, 5));
      } else {
        this.catalogo.buscar(texto, 5).subscribe((lista) => this.mostrarResultados(lista));
      }
    }, 220);
  }

  private mostrarResultados(lista: Producto[]): void {
    this.sugerencias.set(lista);
    this.buscando.set(false);
    this.mostrarSugerencias.set(true);
  }

  protected alTeclearEnBuscador(evento: KeyboardEvent): void {
    const total = this.sugerencias().length;
    if (!this.mostrarSugerencias() || !total) return;
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      this.sugerenciaActiva.update((i) => (i + 1) % total);
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      this.sugerenciaActiva.update((i) => (i <= 0 ? total - 1 : i - 1));
    }
  }

  protected buscar(evento: Event): void {
    evento.preventDefault();
    const activa = this.sugerencias()[this.sugerenciaActiva()];
    if (this.mostrarSugerencias() && activa) {
      this.irAProducto(activa);
      return;
    }
    const q = this.textoBusqueda().trim();
    this.router.navigate(['/productos'], { queryParams: q ? { q } : {} });
    this.limpiarBusqueda();
  }

  protected irAProducto(p: Producto): void {
    this.router.navigate(['/producto', p.id]);
    this.limpiarBusqueda();
  }

  private limpiarBusqueda(): void {
    this.textoBusqueda.set('');
    this.sugerencias.set([]);
    this.mostrarSugerencias.set(false);
    this.inputBusqueda()?.nativeElement.blur();
  }

  protected precio(p: Producto): number {
    return precioDesde(p);
  }

  // ---- Cuenta ----
  /** El cierre de sesión vive en /auth/logout (borra el token, avisa y vuelve al inicio). */
  protected cerrarSesion(): void {
    this.cerrarTodo();
    this.router.navigateByUrl('/auth/logout');
  }
}
