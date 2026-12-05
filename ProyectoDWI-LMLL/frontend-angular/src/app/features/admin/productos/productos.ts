import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { AuthService } from '../../../services/auth.service';
import { CategoriaService } from '../../../services/categoria.service';
import { FiltroProductos, OrdenProductos, ProductoService } from '../../../services/producto.service';
import { ToastService } from '../../../services/toast.service';
import { Producto } from '../../../models/producto.model';
import { PaginaDTO, paginaVacia } from '../../../models/pagina.model';
import { ImgFallbackDirective, PaginationComponent } from '../../../shared/ui';
import { AdminErrores } from '../admin-util';
import { ConfirmarDialogoComponent } from '../confirmar-dialogo';
import { tienePermiso } from '../permisos';

type EstadoFiltro = '' | 'activos' | 'inactivos';
const TAMANIO = 10;

/** Productos del catálogo: búsqueda, filtros, paginación, activar/desactivar y eliminar (solo ADMIN). */
@Component({
  selector: 'app-admin-productos',
  imports: [RouterLink, CurrencyPipe, PaginationComponent, ImgFallbackDirective, ConfirmarDialogoComponent],
  templateUrl: './productos.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProductosComponent {
  private readonly productos = inject(ProductoService);
  private readonly toast = inject(ToastService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly categorias = inject(CategoriaService).categorias;
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  protected readonly puedeEditar = tienePermiso(this.roles, 'productos.editar');
  protected readonly puedeEliminar = tienePermiso(this.roles, 'productos.eliminar');

  // Filtros (se reflejan en la URL para poder compartir o volver atrás).
  protected readonly texto = signal('');
  protected readonly categoriaId = signal<number | null>(null);
  protected readonly genero = signal<FiltroProductos['genero']>('');
  protected readonly estado = signal<EstadoFiltro>('');
  protected readonly orden = signal<OrdenProductos>('nuevos');
  protected readonly pagina = signal(0);

  protected readonly cargando = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly resultado = signal<PaginaDTO<Producto>>(paginaVacia(TAMANIO));
  /** Ids con un cambio de disponibilidad en curso. */
  protected readonly cambiando = signal<ReadonlySet<number>>(new Set());
  protected readonly aEliminar = signal<Producto | null>(null);
  protected readonly eliminando = signal(false);

  protected readonly hayFiltros = computed(
    () => !!(this.texto().trim() || this.categoriaId() || this.genero() || this.estado()),
  );
  protected readonly rango = computed(() => {
    const r = this.resultado();
    if (!r.totalElementos) return '';
    const desde = r.pagina * r.tamanio + 1;
    return `${desde}–${desde + r.contenido.length - 1} de ${r.totalElementos}`;
  });

  private readonly busqueda$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    inject(CategoriaService).cargarCategorias().subscribe();
    const q = this.route.snapshot.queryParamMap;
    this.texto.set(q.get('q') ?? '');
    this.categoriaId.set(Number(q.get('categoria')) || null);
    this.genero.set((q.get('genero') as FiltroProductos['genero']) ?? '');
    this.estado.set((q.get('estado') as EstadoFiltro) ?? '');
    this.orden.set((q.get('orden') as OrdenProductos) || 'nuevos');
    this.pagina.set(Math.max(0, (Number(q.get('pagina')) || 1) - 1));

    this.busqueda$
      .pipe(debounceTime(300), takeUntilDestroyed())
      .subscribe((texto) => {
        // Se compara con el filtro actual (y no con lo último tecleado) por si se usó "Limpiar".
        if (texto.trim() === this.texto().trim()) return;
        this.texto.set(texto);
        this.irAPagina(0);
      });
    this.cargar();
  }

  protected buscar(texto: string): void {
    this.busqueda$.next(texto);
  }

  protected cambiarFiltro<T>(filtro: { set(v: T): void }, valor: T): void {
    filtro.set(valor);
    this.irAPagina(0);
  }

  protected limpiarFiltros(): void {
    this.texto.set('');
    this.categoriaId.set(null);
    this.genero.set('');
    this.estado.set('');
    this.irAPagina(0);
  }

  protected irAPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.router.navigate([], {
      relativeTo: this.route,
      replaceUrl: true,
      queryParams: {
        q: this.texto().trim() || null,
        categoria: this.categoriaId(),
        genero: this.genero() || null,
        estado: this.estado() || null,
        orden: this.orden() === 'nuevos' ? null : this.orden(),
        pagina: pagina > 0 ? pagina + 1 : null,
      },
    });
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.error.set(null);
    const estado = this.estado();
    this.productos
      .listarPaginado({
        pagina: this.pagina(),
        tamanio: TAMANIO,
        texto: this.texto(),
        categoriaId: this.categoriaId(),
        genero: this.genero(),
        orden: this.orden(),
        disponibilidad: estado === 'activos' ? true : estado === 'inactivos' ? false : null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pagina) => {
          // Si se borró el último de la página, volver a la anterior.
          if (!pagina.contenido.length && pagina.pagina > 0 && pagina.totalElementos > 0) {
            this.irAPagina(pagina.totalPaginas - 1);
            return;
          }
          this.resultado.set(pagina);
          this.cargando.set(false);
        },
        error: (err) => {
          this.error.set(this.errores.manejar(err, 'No se pudieron cargar los productos.', false));
          this.cargando.set(false);
        },
      });
  }

  protected stockTotal(p: Producto): number {
    return (p.variantes ?? []).reduce((suma, v) => suma + (v.stock ?? 0), 0);
  }

  protected alternarDisponibilidad(p: Producto): void {
    if (!p.id || !this.puedeEditar) return;
    const id = p.id;
    const nuevo = !p.disponibilidad;
    this.cambiando.update((s) => new Set(s).add(id));
    this.productos.actualizarDisponibilidad(id, nuevo).subscribe({
      next: (actualizado) => {
        this.resultado.update((r) => ({
          ...r,
          contenido: r.contenido.map((x) => (x.id === id ? { ...x, disponibilidad: actualizado.disponibilidad } : x)),
        }));
        this.toast.exito(`${p.nombre} ${actualizado.disponibilidad ? 'ya se muestra en la tienda' : 'quedó oculto en la tienda'}.`);
        this.quitarCambio(id);
      },
      error: (err) => {
        this.errores.manejar(err, 'No se pudo cambiar la disponibilidad.');
        this.quitarCambio(id);
      },
    });
  }

  protected confirmarEliminar(): void {
    const p = this.aEliminar();
    if (!p?.id) return;
    this.eliminando.set(true);
    this.productos.eliminarProducto(p.id).subscribe({
      next: () => {
        this.toast.exito(`Eliminaste "${p.nombre}".`);
        this.eliminando.set(false);
        this.aEliminar.set(null);
        this.cargar();
      },
      error: (err) => {
        this.errores.manejar(err, 'No se pudo eliminar el producto.');
        this.eliminando.set(false);
      },
    });
  }

  private quitarCambio(id: number): void {
    this.cambiando.update((s) => {
      const copia = new Set(s);
      copia.delete(id);
      return copia;
    });
  }
}
