import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { AdminService } from '../../../services/admin.service';
import { CategoriaService } from '../../../services/categoria.service';
import { ProductoService } from '../../../services/producto.service';
import { ToastService } from '../../../services/toast.service';
import { Producto, ProductoDetalle } from '../../../models/producto.model';
import { ImgFallbackDirective } from '../../../shared/ui';
import { AdminErrores, erroresDeCampo } from '../admin-util';
import { ConfirmarDialogoComponent } from '../confirmar-dialogo';
import { tienePermiso } from '../permisos';
import {
  GENEROS,
  aNuevaVariante,
  aProductoRequest,
  crearFormularioProducto,
  crearFormularioVariante,
  desdeProducto,
  mensajeDeError,
} from './producto-form.model';

/**
 * Crear / editar un producto (formulario reactivo) y gestionar sus variantes
 * (agregar talla/color/stock y, para ADMIN o ALMACENERO, reabastecer).
 * Rutas: /admin/productos/nuevo y /admin/productos/:id.
 */
@Component({
  selector: 'app-admin-producto-form',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, ImgFallbackDirective, ConfirmarDialogoComponent],
  templateUrl: './producto-form.html',
  styleUrl: './producto-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminProductoFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly productos = inject(ProductoService);
  private readonly admin = inject(AdminService);
  private readonly toast = inject(ToastService);
  private readonly errores = inject(AdminErrores);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly categorias = inject(CategoriaService).categorias;
  private readonly roles = inject(AuthService).currentUser()?.roles ?? [];

  protected readonly generos = GENEROS;
  protected readonly puedeReabastecer = tienePermiso(this.roles, 'inventario.reabastecer');

  protected readonly id = Number(this.route.snapshot.paramMap.get('id')) || null;
  protected readonly esNuevo = this.id === null;
  /** Recién creado: se invita a agregar la primera variante. */
  protected readonly recienCreado = this.route.snapshot.queryParamMap.has('creado');
  /** Descripción escrita al crear (llega en el estado de la navegación). */
  private readonly descripcionInicial: string =
    (this.router.currentNavigation()?.extras.state?.['descripcion'] as string | undefined) ?? '';

  protected readonly form = crearFormularioProducto(this.fb);
  protected readonly formVariante = crearFormularioVariante(this.fb);
  protected readonly mensaje = mensajeDeError;

  protected readonly producto = signal<Producto | null>(null);
  protected readonly cargando = signal(!this.esNuevo);
  protected readonly errorCarga = signal<string | null>(null);
  protected readonly guardando = signal(false);
  protected readonly agregando = signal(false);

  protected readonly aReabastecer = signal<ProductoDetalle | null>(null);
  protected readonly reabasteciendo = signal(false);
  protected readonly cantidadReabastecer = this.fb.control(10);

  private readonly valor = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  /** Vista previa en vivo de cómo se verá en la tienda. */
  protected readonly vista = computed(() => {
    const v = this.valor();
    const categoria = this.categorias().find((c) => c.id === Number(v.categoriaId));
    return {
      nombre: v.nombre?.trim() || 'Nombre del producto',
      imagen: v.imagenUrl?.trim() || '/img/logo.png',
      precio: Number(v.precioBase) || 0,
      detalle: [categoria?.nombre, v.genero].filter(Boolean).join(' · ') || 'Categoría · Género',
      disponible: !!v.disponibilidad,
    };
  });

  protected readonly variantes = computed(() => this.producto()?.variantes ?? []);
  protected readonly stockTotal = computed(() => this.variantes().reduce((s, v) => s + (v.stock ?? 0), 0));

  private readonly campoTalla = viewChild<ElementRef<HTMLInputElement>>('campoTalla');

  constructor() {
    inject(CategoriaService).cargarCategorias().subscribe();
    if (!this.esNuevo) this.cargar();
  }

  protected cargar(): void {
    if (!this.id) return;
    this.cargando.set(true);
    this.errorCarga.set(null);
    this.productos.obtener(this.id).subscribe({
      next: (p) => {
        this.producto.set(p);
        const valores = desdeProducto(p);
        if (!valores.descripcion && this.descripcionInicial) valores.descripcion = this.descripcionInicial;
        this.form.reset(valores);
        this.cargando.set(false);
        if (this.recienCreado) setTimeout(() => this.campoTalla()?.nativeElement.focus(), 0);
      },
      error: (err) => {
        this.errorCarga.set(this.errores.manejar(err, 'No se pudo cargar el producto.', false));
        this.cargando.set(false);
      },
    });
  }

  protected guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.enfocarPrimerError('form-producto');
      return;
    }
    this.guardando.set(true);
    const cuerpo = aProductoRequest(this.form.getRawValue());
    const peticion = this.id ? this.productos.actualizarProducto(this.id, cuerpo) : this.productos.crearProducto(cuerpo);
    peticion.subscribe({
      next: (p) => {
        this.guardando.set(false);
        if (this.esNuevo) {
          this.toast.exito(`Creaste "${p.nombre}". Ahora agrega sus variantes.`);
          // La descripción vive en las variantes: se lleva a la edición para usarla en la primera.
          this.router.navigate(['/admin/productos', p.id], {
            queryParams: { creado: 1 },
            state: { descripcion: this.form.controls.descripcion.value },
          });
        } else {
          this.toast.exito('Guardaste los cambios del producto.');
          this.producto.update((actual) => (actual ? { ...actual, ...p, variantes: p.variantes ?? actual.variantes } : p));
          this.form.markAsPristine();
          this.cargar();
        }
      },
      error: (err) => {
        this.guardando.set(false);
        this.aplicarErroresServidor(err, this.form.controls);
        this.errores.manejar(err, 'No se pudo guardar el producto.');
      },
    });
  }

  protected agregarVariante(): void {
    if (!this.id) return;
    if (this.formVariante.invalid) {
      this.formVariante.markAllAsTouched();
      this.enfocarPrimerError('form-variante');
      return;
    }
    this.agregando.set(true);
    const cuerpo = aNuevaVariante(this.formVariante.getRawValue(), this.form.controls.descripcion.value);
    this.productos.agregarVariante(this.id, cuerpo).subscribe({
      next: (v) => {
        this.agregando.set(false);
        this.toast.exito(`Agregaste la variante ${v.talla} · ${v.color} (${v.sku}).`);
        this.formVariante.reset({ talla: '', color: cuerpo.color, stock: null, precioAdicional: 0, sku: '', marca: cuerpo.marca ?? '' });
        this.cargar();
        setTimeout(() => this.campoTalla()?.nativeElement.focus(), 0);
      },
      error: (err) => {
        this.agregando.set(false);
        this.aplicarErroresServidor(err, this.formVariante.controls);
        this.errores.manejar(err, 'No se pudo agregar la variante.');
      },
    });
  }

  protected abrirReabastecer(v: ProductoDetalle): void {
    this.cantidadReabastecer.setValue(10);
    this.aReabastecer.set(v);
  }

  protected confirmarReabastecer(): void {
    const v = this.aReabastecer();
    const cantidad = Math.trunc(Number(this.cantidadReabastecer.value));
    if (!v || !(cantidad >= 1 && cantidad <= 10000)) {
      this.toast.error('Ingresa una cantidad entre 1 y 10000.');
      return;
    }
    this.reabasteciendo.set(true);
    this.admin.reabastecer(v.id, cantidad).subscribe({
      next: (item) => {
        this.reabasteciendo.set(false);
        this.aReabastecer.set(null);
        this.producto.update((p) =>
          p ? { ...p, variantes: p.variantes?.map((x) => (x.id === v.id ? { ...x, stock: item.stock } : x)) } : p,
        );
        this.toast.exito(`Stock de ${v.sku}: ${item.stock} unidades.`);
      },
      error: (err) => {
        this.reabasteciendo.set(false);
        this.errores.manejar(err, 'No se pudo reabastecer.');
      },
    });
  }

  /** Muestra en cada campo el mensaje del backend (400 con `errores`). */
  private aplicarErroresServidor(err: unknown, controles: { [campo: string]: AbstractControl }): void {
    for (const [campo, mensaje] of Object.entries(erroresDeCampo(err))) {
      const control = controles[campo] as AbstractControl | undefined;
      if (control) {
        control.setErrors({ servidor: mensaje });
        control.markAsTouched();
      }
    }
  }

  private enfocarPrimerError(formId: string): void {
    setTimeout(() => {
      const campo = document.querySelector<HTMLElement>(`#${formId} .ng-invalid:not(form)`);
      campo?.focus();
    }, 0);
  }
}
