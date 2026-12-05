import { AbstractControl, NonNullableFormBuilder, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { ProductoRequest } from '../../../services/producto.service';
import { NuevaVariante } from '../../../models/admin.model';
import { Producto } from '../../../models/producto.model';

/**
 * Formularios reactivos del panel de productos, con las mismas reglas que valida el backend
 * (ProductoRequest y VarianteRequest, ver docs/API.md → "Catálogo").
 */

export type Genero = 'Hombre' | 'Mujer' | 'Unisex';
export const GENEROS: readonly Genero[] = ['Hombre', 'Mujer', 'Unisex'];

/** Rechaza textos que solo tienen espacios (Validators.required no lo hace). */
export const noVacio: ValidatorFn = (c: AbstractControl): ValidationErrors | null =>
  typeof c.value === 'string' && c.value.length > 0 && !c.value.trim() ? { required: true } : null;

/** Máximo de decimales (montos en soles: 2). */
export const maxDecimales =
  (n: number): ValidatorFn =>
  (c: AbstractControl): ValidationErrors | null => {
    if (c.value === null || c.value === '' || c.value === undefined) return null;
    const [, dec = ''] = String(c.value).split('.');
    return dec.length > n ? { decimales: { maximo: n } } : null;
  };

/** URL absoluta (http/https) o ruta local del servidor (`/img/...`). Vacío = imagen por defecto. */
export const PATRON_IMAGEN = /^(https?:\/\/\S+|\/\S+)$/;

export function crearFormularioProducto(fb: NonNullableFormBuilder) {
  return fb.group({
    nombre: fb.control('', [Validators.required, noVacio, Validators.maxLength(120)]),
    categoriaId: fb.control<number | null>(null, Validators.required),
    genero: fb.control<Genero | ''>('', Validators.required),
    precioBase: fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0.01),
      Validators.max(99999.99),
      maxDecimales(2),
    ]),
    imagenUrl: fb.control('', [Validators.maxLength(255), Validators.pattern(PATRON_IMAGEN)]),
    /** La API guarda la descripción por variante: se usa como descripción de las variantes nuevas. */
    descripcion: fb.control('', [Validators.maxLength(255)]),
    disponibilidad: fb.control(true),
  });
}

export type FormularioProducto = ReturnType<typeof crearFormularioProducto>;

export function crearFormularioVariante(fb: NonNullableFormBuilder) {
  return fb.group({
    talla: fb.control('', [Validators.required, noVacio, Validators.maxLength(20)]),
    color: fb.control('', [Validators.required, noVacio, Validators.maxLength(30)]),
    stock: fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(100000), maxDecimales(0)]),
    precioAdicional: fb.control<number | null>(0, [Validators.min(0), Validators.max(99999.99), maxDecimales(2)]),
    sku: fb.control('', [Validators.maxLength(20), Validators.pattern(/^[A-Za-z0-9-]*$/)]),
    marca: fb.control('', [Validators.maxLength(40)]),
  });
}

export type FormularioVariante = ReturnType<typeof crearFormularioVariante>;

/** Valor del formulario → cuerpo de POST/PUT /api/productos (textos recortados, imagen vacía = por defecto). */
export function aProductoRequest(v: FormularioProducto['value']): ProductoRequest {
  const imagen = (v.imagenUrl ?? '').trim();
  return {
    nombre: (v.nombre ?? '').trim(),
    categoriaId: Number(v.categoriaId),
    genero: v.genero as Genero,
    precioBase: Number(v.precioBase),
    disponibilidad: !!v.disponibilidad,
    ...(imagen ? { imagenUrl: imagen } : {}),
  };
}

/** Producto del backend → valores del formulario (la descripción sale de su primera variante). */
export function desdeProducto(p: Producto): FormularioProducto['value'] {
  return {
    nombre: p.nombre,
    categoriaId: p.categoriaId,
    genero: (GENEROS as readonly string[]).includes(p.genero) ? (p.genero as Genero) : '',
    precioBase: p.precioBase,
    imagenUrl: p.imagenUrl === '/img/logo.png' ? '' : (p.imagenUrl ?? ''),
    descripcion: p.variantes?.find((x) => x.descripcion)?.descripcion ?? '',
    disponibilidad: p.disponibilidad,
  };
}

/** Valor del formulario de variante → cuerpo de POST /api/productos/{id}/variantes. */
export function aNuevaVariante(v: FormularioVariante['value'], descripcion?: string): NuevaVariante {
  const sku = (v.sku ?? '').trim().toUpperCase();
  const marca = (v.marca ?? '').trim();
  const desc = (descripcion ?? '').trim();
  return {
    talla: (v.talla ?? '').trim(),
    color: (v.color ?? '').trim(),
    stock: Number(v.stock),
    precioAdicional: Number(v.precioAdicional) || 0,
    ...(sku ? { sku } : {}),
    ...(marca ? { marca } : {}),
    ...(desc ? { descripcion: desc } : {}),
  };
}

/** Mensaje de error en español para un control (o null si es válido o no se ha tocado). */
export function mensajeDeError(c: AbstractControl | null, etiqueta: string): string | null {
  if (!c || !c.errors || !(c.touched || c.dirty)) return null;
  const e = c.errors;
  if (e['servidor']) return e['servidor'];
  if (e['required']) return `${etiqueta}: este dato es obligatorio.`;
  if (e['maxlength']) return `${etiqueta}: máximo ${e['maxlength'].requiredLength} caracteres.`;
  if (e['min']) return `${etiqueta}: el mínimo es ${e['min'].min}.`;
  if (e['max']) return `${etiqueta}: el máximo es ${e['max'].max}.`;
  if (e['decimales']) {
    return e['decimales'].maximo === 0 ? `${etiqueta}: usa un número entero.` : `${etiqueta}: máximo ${e['decimales'].maximo} decimales.`;
  }
  if (e['pattern']) {
    return etiqueta === 'Imagen'
      ? 'Imagen: usa una URL que empiece con https:// o una ruta como /img/productos/foto.jpg.'
      : `${etiqueta}: solo letras, números y guiones.`;
  }
  return `${etiqueta}: revisa este dato.`;
}
