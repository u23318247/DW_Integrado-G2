import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import {
  aNuevaVariante,
  aProductoRequest,
  crearFormularioProducto,
  crearFormularioVariante,
  desdeProducto,
  mensajeDeError,
} from './producto-form.model';
import { producto, variante } from '../../../testing/productos.mock';

describe('Formulario de producto (panel)', () => {
  let fb: NonNullableFormBuilder;

  beforeEach(() => {
    fb = TestBed.inject(NonNullableFormBuilder);
  });

  function valido() {
    const form = crearFormularioProducto(fb);
    form.setValue({
      nombre: 'Polo Andes',
      categoriaId: 2,
      genero: 'Unisex',
      precioBase: 59.9,
      imagenUrl: '',
      descripcion: 'Algodón pima',
      disponibilidad: true,
    });
    return form;
  }

  it('vacío es inválido y pide nombre, categoría, género y precio', () => {
    const form = crearFormularioProducto(fb);
    expect(form.valid).toBe(false);
    for (const campo of ['nombre', 'categoriaId', 'genero', 'precioBase'] as const) {
      expect(form.controls[campo].hasError('required')).toBe(true);
    }
    // imagen, descripción y disponibilidad no son obligatorias
    expect(form.controls.imagenUrl.valid).toBe(true);
    expect(form.controls.descripcion.valid).toBe(true);
  });

  it('aplica las reglas del backend: nombre solo espacios, precio > 0 y ≤ 99 999.99 con 2 decimales, imagen URL o ruta', () => {
    const form = valido();
    expect(form.valid).toBe(true);

    form.controls.nombre.setValue('   ');
    expect(form.controls.nombre.hasError('required')).toBe(true);
    form.controls.nombre.setValue('x'.repeat(121));
    expect(form.controls.nombre.hasError('maxlength')).toBe(true);

    form.controls.precioBase.setValue(0);
    expect(form.controls.precioBase.hasError('min')).toBe(true);
    form.controls.precioBase.setValue(100000);
    expect(form.controls.precioBase.hasError('max')).toBe(true);
    form.controls.precioBase.setValue(10.555);
    expect(form.controls.precioBase.hasError('decimales')).toBe(true);
    form.controls.precioBase.setValue(10.5);
    expect(form.controls.precioBase.valid).toBe(true);

    form.controls.imagenUrl.setValue('foto.jpg');
    expect(form.controls.imagenUrl.hasError('pattern')).toBe(true);
    form.controls.imagenUrl.setValue('/img/productos/polo.jpg');
    expect(form.controls.imagenUrl.valid).toBe(true);
    form.controls.imagenUrl.setValue('https://images.unsplash.com/photo.jpg');
    expect(form.controls.imagenUrl.valid).toBe(true);
  });

  it('arma el cuerpo de la API recortando textos y sin imagen si está vacía', () => {
    const form = valido();
    form.controls.nombre.setValue('  Polo Andes  ');
    expect(aProductoRequest(form.getRawValue())).toEqual({
      nombre: 'Polo Andes',
      categoriaId: 2,
      genero: 'Unisex',
      precioBase: 59.9,
      disponibilidad: true,
    });
    form.controls.imagenUrl.setValue(' /img/x.jpg ');
    expect(aProductoRequest(form.getRawValue()).imagenUrl).toBe('/img/x.jpg');
  });

  it('carga un producto existente (la descripción sale de sus variantes y el logo cuenta como sin imagen)', () => {
    const p = producto({ imagenUrl: '/img/logo.png', variantes: [variante({ descripcion: 'Felpa francesa' })] });
    const valores = desdeProducto(p);
    expect(valores.imagenUrl).toBe('');
    expect(valores.descripcion).toBe('Felpa francesa');
    expect(valores.genero).toBe('Unisex');
  });

  it('variante: talla, color y stock entero obligatorios; SKU en mayúsculas y descripción del producto', () => {
    const form = crearFormularioVariante(fb);
    expect(form.valid).toBe(false);
    form.patchValue({ talla: 'M', color: 'Negro', stock: 2.5 });
    expect(form.controls.stock.hasError('decimales')).toBe(true);
    form.patchValue({ stock: 5, precioAdicional: 5, sku: 'pol-m-01' });
    expect(form.valid).toBe(true);
    expect(aNuevaVariante(form.getRawValue(), ' Algodón ')).toEqual({
      talla: 'M', color: 'Negro', stock: 5, precioAdicional: 5, sku: 'POL-M-01', descripcion: 'Algodón',
    });
    form.controls.sku.setValue('con espacio');
    expect(form.controls.sku.hasError('pattern')).toBe(true);
  });

  it('da mensajes en español solo cuando el campo fue tocado', () => {
    const form = crearFormularioProducto(fb);
    const nombre = form.controls.nombre;
    expect(mensajeDeError(nombre, 'Nombre')).toBeNull();
    nombre.markAsTouched();
    expect(mensajeDeError(nombre, 'Nombre')).toBe('Nombre: este dato es obligatorio.');
    nombre.setErrors({ servidor: 'El nombre es obligatorio.' });
    expect(mensajeDeError(nombre, 'Nombre')).toBe('El nombre es obligatorio.');
  });
});
