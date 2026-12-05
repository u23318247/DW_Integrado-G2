import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';

import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { PAGO_CONFIG_RESPALDO, PaymentService } from '../../services/payment.service';
import { ToastService } from '../../services/toast.service';
import { CartItem } from '../../models/cart.model';
import {
  CheckoutRequest,
  ComprobanteType,
  Cotizacion,
  CotizacionRequest,
  LineaCotizacion,
  PagoConfig,
  PaymentMethod,
  getPaymentMethodLabel,
} from '../../models/payment';
import { EmptyStateComponent, IMAGEN_PRODUCTO_RESPALDO, ImgFallbackDirective, SolesPipe } from '../../shared/ui';
import {
  PATRON_CELULAR,
  PATRON_DNI,
  PATRON_RUC,
  erroresDeCampo,
  formatearTarjeta,
  formatearVencimiento,
  marcaTarjeta,
  mensajeError,
  separarNombre,
  validadorTarjeta,
  validadorVencimiento,
} from '../../shared/utils';

/** Distritos sugeridos (el backend define la tarifa de envío por distrito). */
const DISTRITOS = [
  'Miraflores', 'San Isidro', 'Santiago de Surco', 'San Borja', 'La Molina', 'Barranco', 'Jesús María',
  'Lince', 'Magdalena del Mar', 'Pueblo Libre', 'San Miguel', 'Los Olivos', 'San Martín de Porres',
  'Comas', 'Ate', 'Chorrillos', 'Surquillo', 'Breña', 'La Victoria', 'Cercado de Lima', 'San Juan de Lurigancho',
  'Callao', 'Bellavista', 'La Perla', 'Arequipa', 'Cusco', 'Trujillo', 'Piura', 'Chiclayo', 'Huancayo',
];

const CLAVE_ENVIO = 'lmll_checkout_envio';

/** Mensajes de error por campo (cuando el valor no cumple). */
const MENSAJES: Record<string, Record<string, string>> = {
  nombres: { required: 'Ingresa tus nombres.' },
  apellidos: { required: 'Ingresa tus apellidos.' },
  dni: { required: 'Ingresa tu DNI.', pattern: 'El DNI debe tener 8 dígitos.' },
  email: { required: 'Ingresa tu correo.', email: 'Revisa el formato del correo (ej. nombre@correo.com).' },
  telefono: { required: 'Ingresa tu celular.', pattern: 'El celular debe tener 9 dígitos y empezar con 9.' },
  direccion: { required: 'Ingresa la dirección de entrega.', minlength: 'La dirección es muy corta (mínimo 5 caracteres).' },
  distrito: { required: 'Ingresa el distrito: define el costo de envío.' },
  ruc: { required: 'Ingresa el RUC de la empresa.', pattern: 'El RUC tiene 11 dígitos y empieza con 10, 15, 17 o 20.' },
  razonSocial: { required: 'Ingresa la razón social.', minlength: 'La razón social es muy corta.' },
  numero: { required: 'Ingresa el número de la tarjeta.', tarjeta: 'El número de tarjeta no es válido.' },
  titular: { required: 'Ingresa el nombre como figura en la tarjeta.' },
  vencimiento: { required: 'Ingresa el vencimiento.', formato: 'Usa el formato MM/AA (ej. 12/29).', vencida: 'La tarjeta está vencida.' },
  cvv: { required: 'Ingresa el CVV.', pattern: 'El CVV tiene 3 o 4 dígitos.' },
  celular: { required: 'Ingresa el celular de tu billetera.', pattern: 'El celular debe tener 9 dígitos y empezar con 9.' },
  codigo: { required: 'Ingresa el código de aprobación.', pattern: 'El código de aprobación tiene 6 dígitos.' },
};

/** Campo de la API (errores de un 400) → control del formulario. */
const CAMPOS_API: Record<string, string> = {
  'cliente.nombres': 'nombres', 'cliente.apellidos': 'apellidos', 'cliente.dni': 'dni',
  'cliente.email': 'email', 'cliente.telefono': 'telefono', 'envio.direccion': 'direccion',
  'envio.distrito': 'distrito', 'envio.provincia': 'provincia', 'envio.departamento': 'departamento',
  'envio.referencia': 'referencia', ruc: 'ruc', razonSocial: 'razonSocial',
};

/**
 * Checkout en dos pasos con la pasarela SIMULADA (docs/API.md → sección 6):
 *  1. Entrega y comprobante (boleta/factura).  2. Método de pago y pago.
 * El resumen sale de `POST /api/checkout/cotizar` (precios, stock, cupón, envío e IGV reales)
 * y la compra es una sola llamada a `POST /api/checkout`.
 */
@Component({
  selector: 'app-pago',
  imports: [ReactiveFormsModule, RouterLink, ImgFallbackDirective, SolesPipe, EmptyStateComponent],
  templateUrl: './pago.html',
  styleUrl: './pago.scss',
})
export class PagoComponent {
  protected readonly cart = inject(CartService);
  protected readonly auth = inject(AuthService);
  private readonly payment = inject(PaymentService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly respaldo = IMAGEN_PRODUCTO_RESPALDO;
  protected readonly distritos = DISTRITOS;
  protected readonly etiquetaMetodo = getPaymentMethodLabel;
  protected readonly formatearTarjeta = formatearTarjeta;

  // ---------- Estado ----------
  protected readonly paso = signal<1 | 2>(1);
  protected readonly config = signal<PagoConfig>(PAGO_CONFIG_RESPALDO);
  protected readonly metodo = signal<PaymentMethod>('TARJETA_CREDITO');
  protected readonly cotizacion = signal<Cotizacion | null>(null);
  protected readonly cotizando = signal(false);
  protected readonly errorCotizacion = signal<string | null>(null);
  protected readonly pagando = signal(false);
  protected readonly pagado = signal(false);
  protected readonly errorPago = signal<{ titulo: string; mensaje: string } | null>(null);
  protected readonly errorPaso1 = signal<string | null>(null);
  protected readonly resumenAbierto = signal(false);
  protected readonly codigoCupon = signal('');
  protected readonly validandoCupon = signal(false);
  protected readonly mensajeCupon = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  private readonly refrescar = signal(0);
  private idempotencyKey = this.payment.generarIdempotencyKey();

  // ---------- Formularios ----------
  protected readonly datos = this.fb.group({
    nombres: ['', [Validators.required, Validators.maxLength(60)]],
    apellidos: ['', [Validators.required, Validators.maxLength(60)]],
    dni: ['', [Validators.required, Validators.pattern(PATRON_DNI)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    telefono: ['', [Validators.required, Validators.pattern(PATRON_CELULAR)]],
    direccion: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(150)]],
    distrito: ['', [Validators.required, Validators.maxLength(60)]],
    provincia: ['Lima', [Validators.maxLength(60)]],
    departamento: ['Lima', [Validators.maxLength(60)]],
    referencia: ['', [Validators.maxLength(120)]],
    tipoComprobante: ['BOLETA' as ComprobanteType],
    ruc: [{ value: '', disabled: true }, [Validators.required, Validators.pattern(PATRON_RUC)]],
    razonSocial: [{ value: '', disabled: true }, [Validators.required, Validators.minLength(3), Validators.maxLength(150)]],
  });

  protected readonly pago = this.fb.group({
    tarjeta: this.fb.group({
      numero: ['', [Validators.required, validadorTarjeta()]],
      titular: ['', [Validators.required, Validators.maxLength(60)]],
      vencimiento: ['', [Validators.required, validadorVencimiento()]],
      cvv: ['', [Validators.required, Validators.pattern(/^\d{3,4}$/)]],
    }),
    billetera: this.fb.group({
      celular: ['', [Validators.required, Validators.pattern(PATRON_CELULAR)]],
      codigo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    }),
  });

  // ---------- Derivados ----------
  protected readonly esTarjeta = computed(() => this.metodo() === 'TARJETA_CREDITO' || this.metodo() === 'TARJETA_DEBITO');
  private readonly numeroTarjeta = toSignal(this.pago.controls.tarjeta.controls.numero.valueChanges, { initialValue: '' });
  protected readonly marca = computed(() => marcaTarjeta(this.numeroTarjeta()));
  protected readonly esFactura = toSignal(
    this.datos.controls.tipoComprobante.valueChanges.pipe(map((t) => t === 'FACTURA')),
    { initialValue: false },
  );

  /** Distrito escrito (con pausa) para cotizar el envío. */
  protected readonly distrito = toSignal(
    this.datos.controls.distrito.valueChanges.pipe(debounceTime(500), map((d) => d.trim()), distinctUntilChanged()),
    { initialValue: '' },
  );

  /** Prendas antiguas guardadas sin variante: no se pueden comprar. */
  protected readonly sinVariante = computed(() => this.cart.items().filter((i) => !(Number(i.id) > 0)));

  protected readonly lineasConProblema = computed(() => (this.cotizacion()?.items ?? []).filter((l) => !l.disponible));

  protected readonly puedePagar = computed(() => {
    const c = this.cotizacion();
    return !!c && c.items.some((l) => l.disponible) && !this.lineasConProblema().length && !this.sinVariante().length;
  });

  protected readonly totalAPagar = computed(() => this.cotizacion()?.total ?? null);

  /** Lo que se cotiza; `vuelta` fuerza una nueva cotización con los mismos datos. */
  private readonly solicitud = computed<{ req: CotizacionRequest | null; vuelta: number }>(() => {
    const vuelta = this.refrescar();
    const items = this.payment.itemsParaApi(this.cart.items());
    if (!items.length) return { req: null, vuelta };
    return { req: { items, cuponCodigo: this.cart.cupon()?.codigo ?? null, distrito: this.distrito() || null }, vuelta };
  });

  constructor() {
    this.payment.obtenerConfig().pipe(takeUntilDestroyed()).subscribe((cfg) => {
      this.config.set(cfg);
      if (cfg.metodos?.length && !cfg.metodos.includes(this.metodo())) this.elegirMetodo(cfg.metodos[0]);
    });
    this.elegirMetodo('TARJETA_CREDITO');
    this.escucharCotizacion();
    this.escucharFormulario();
    this.prellenar();
  }

  // ---------- Cotización ----------

  private escucharCotizacion(): void {
    toObservable(this.solicitud)
      .pipe(
        debounceTime(100),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        map((s) => s.req),
        switchMap((req) => {
          if (!req) return of(null);
          this.cotizando.set(true);
          return this.payment.cotizar(req).pipe(
            catchError((err) => {
              this.errorCotizacion.set(mensajeError(err, 'No pudimos calcular el total. Inténtalo de nuevo.'));
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((c) => {
        this.cotizando.set(false);
        if (!c) return;
        this.errorCotizacion.set(null);
        this.cotizacion.set(c);
        // Cupón que dejó de aplicar (vencido, monto mínimo…): se quita y se avisa.
        if (c.cupon && !c.cupon.valido && this.cart.cupon()) {
          this.cart.quitarCupon();
          this.mensajeCupon.set({ tipo: 'error', texto: c.cupon.mensaje });
        }
      });
  }

  protected reintentarCotizacion(): void {
    this.refrescar.update((n) => n + 1);
  }

  /** Corrige la bolsa según la cotización: baja al stock disponible o quita lo agotado. */
  protected ajustarBolsa(): void {
    for (const linea of this.lineasConProblema()) {
      const item = this.cart.items().find((i) => Number(i.id) === linea.varianteId);
      if (!item) continue;
      const clave = this.cart.claveDe(item);
      if (linea.stockDisponible > 0 && linea.productoId) this.cart.actualizarCantidad(clave, linea.stockDisponible);
      else this.cart.eliminar(clave);
    }
  }

  protected quitarSinVariante(): void {
    for (const item of this.sinVariante()) this.cart.eliminar(this.cart.claveDe(item));
  }

  /** Datos de la línea cotizada para un ítem de la bolsa (precio y stock oficiales). */
  protected lineaDe(item: CartItem): LineaCotizacion | undefined {
    return this.cotizacion()?.items.find((l) => l.varianteId === Number(item.id));
  }

  protected aplicarCupon(evento: Event): void {
    evento.preventDefault();
    if (!this.codigoCupon().trim()) return;
    this.validandoCupon.set(true);
    this.mensajeCupon.set(null);
    this.cart.aplicarCupon(this.codigoCupon()).subscribe((res) => {
      this.validandoCupon.set(false);
      if (res.valido) {
        this.codigoCupon.set('');
        this.mensajeCupon.set({ tipo: 'ok', texto: res.mensaje ?? `Cupón aplicado: ${res.porcentajeDescuento}% de descuento.` });
      } else {
        this.mensajeCupon.set({ tipo: 'error', texto: res.mensaje ?? 'El cupón no es válido.' });
      }
    });
  }

  protected quitarCupon(): void {
    this.cart.quitarCupon();
    this.mensajeCupon.set(null);
  }

  // ---------- Formulario ----------

  private escucharFormulario(): void {
    const { tipoComprobante, ruc, razonSocial, dni } = this.datos.controls;
    tipoComprobante.valueChanges.pipe(takeUntilDestroyed()).subscribe((tipo) => {
      if (tipo === 'FACTURA') {
        ruc.enable();
        razonSocial.enable();
      } else {
        ruc.disable();
        razonSocial.disable();
      }
    });

    // Autocompletar nombres con el DNI y la razón social con el RUC (si el backend los encuentra).
    dni.valueChanges
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        filter((v) => PATRON_DNI.test(v) && (!this.datos.controls.nombres.value || !this.datos.controls.apellidos.value)),
        switchMap((v) => this.http.get<{ encontrado: boolean; nombres?: string; apellidos?: string }>(`/api/consulta/dni/${v}`).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((r) => {
        if (!r?.encontrado) return;
        this.rellenarSiVacio({ nombres: r.nombres ?? '', apellidos: r.apellidos ?? '' });
      });

    ruc.valueChanges
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        filter((v) => PATRON_RUC.test(v) && !razonSocial.value),
        switchMap((v) => this.http.get<{ encontrado: boolean; razonSocial?: string }>(`/api/consulta/ruc/${v}`).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((r) => {
        if (r?.encontrado && r.razonSocial) this.rellenarSiVacio({ razonSocial: r.razonSocial });
      });
  }

  /** Prellena con la sesión, el perfil (`/api/auth/me`) y la última dirección usada en este navegador. */
  private prellenar(): void {
    const usuario = this.auth.currentUser();
    if (usuario) {
      this.rellenarSiVacio({ email: usuario.email, ...separarNombre(usuario.nombre.includes('@') ? '' : usuario.nombre) });
    }
    const envio = this.leerEnvioGuardado();
    if (envio) this.rellenarSiVacio(envio, true);

    this.auth.obtenerPerfil().pipe(takeUntilDestroyed()).subscribe({
      next: (perfil) => {
        const u = perfil?.usuario;
        if (!u) return;
        this.rellenarSiVacio({ dni: u.dni ?? '', telefono: u.telefono ?? '', email: u.email ?? '', ...separarNombre(u.nombre) });
      },
      error: () => undefined,
    });
  }

  private rellenarSiVacio(valores: Record<string, string | undefined>, inclusoPorDefecto = false): void {
    for (const [campo, valor] of Object.entries(valores)) {
      const control = this.datos.get(campo);
      if (!control || !valor) continue;
      const actual = String(control.value ?? '').trim();
      const esPorDefecto = inclusoPorDefecto && (campo === 'provincia' || campo === 'departamento');
      if ((!actual || esPorDefecto) && !control.dirty) control.setValue(valor);
    }
  }

  private leerEnvioGuardado(): Record<string, string> | null {
    try {
      const raw = localStorage.getItem(CLAVE_ENVIO);
      const datos = raw ? JSON.parse(raw) : null;
      return datos && datos.email === this.auth.currentUser()?.email ? datos.envio : null;
    } catch {
      return null;
    }
  }

  private guardarEnvio(): void {
    const v = this.datos.getRawValue();
    const envio = { direccion: v.direccion, distrito: v.distrito, provincia: v.provincia, departamento: v.departamento, referencia: v.referencia };
    try {
      localStorage.setItem(CLAVE_ENVIO, JSON.stringify({ email: this.auth.currentUser()?.email, envio }));
    } catch {
      // sin almacenamiento
    }
  }

  /** Mensaje de error de un control (solo si ya fue tocado). */
  protected error(control: AbstractControl | null, campo: string): string | null {
    if (!control || control.valid || control.disabled || !(control.touched || control.dirty)) return null;
    const errores = control.errors ?? {};
    if (errores['servidor']) return errores['servidor'];
    const tipo = Object.keys(errores)[0];
    if (tipo === 'maxlength') return `Máximo ${errores['maxlength'].requiredLength} caracteres.`;
    return MENSAJES[campo]?.[tipo] ?? 'Revisa este dato.';
  }

  protected continuar(): void {
    if (this.datos.invalid) {
      this.datos.markAllAsTouched();
      this.errorPaso1.set('Revisa los campos marcados en rojo.');
      this.enfocarPrimerError();
      return;
    }
    this.errorPaso1.set(null);
    this.guardarEnvio();
    this.paso.set(2);
    this.irArriba();
  }

  protected editarDatos(): void {
    this.paso.set(1);
    this.irArriba();
  }

  // ---------- Pago ----------

  protected elegirMetodo(metodo: PaymentMethod): void {
    this.metodo.set(metodo);
    const { tarjeta, billetera } = this.pago.controls;
    if (metodo === 'YAPE' || metodo === 'PLIN') {
      tarjeta.disable();
      billetera.enable();
    } else {
      billetera.disable();
      tarjeta.enable();
    }
    this.errorPago.set(null);
  }

  protected alEscribirTarjeta(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.pago.controls.tarjeta.controls.numero.setValue(formatearTarjeta(input.value));
  }

  protected alEscribirVencimiento(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.pago.controls.tarjeta.controls.vencimiento.setValue(formatearVencimiento(input.value));
  }

  /** Llena la tarjeta de prueba indicada (pasarela simulada). */
  protected usarTarjeta(numero: string): void {
    if (!this.esTarjeta()) this.elegirMetodo('TARJETA_CREDITO');
    const { nombres, apellidos } = this.datos.getRawValue();
    const anio = (new Date().getFullYear() + 3) % 100;
    this.pago.controls.tarjeta.setValue({
      numero: formatearTarjeta(numero),
      titular: `${nombres} ${apellidos}`.trim().toUpperCase() || 'CLIENTE PRUEBA',
      vencimiento: `12/${String(anio).padStart(2, '0')}`,
      cvv: '123',
    });
    this.errorPago.set(null);
  }

  /** Llena la billetera (Yape/Plin) de prueba con el código indicado. */
  protected usarBilletera(codigo: string): void {
    if (this.esTarjeta()) this.elegirMetodo('YAPE');
    this.pago.controls.billetera.setValue({ celular: this.config().billeteraPrueba.celular, codigo });
    this.errorPago.set(null);
  }

  protected pagar(): void {
    if (this.pagando()) return;
    if (this.datos.invalid) {
      this.editarDatos();
      this.datos.markAllAsTouched();
      return;
    }
    if (this.pago.invalid) {
      this.pago.markAllAsTouched();
      this.enfocarPrimerError();
      return;
    }
    if (!this.puedePagar()) {
      this.errorPago.set({ titulo: 'Revisa tu bolsa', mensaje: 'Hay prendas sin stock suficiente o el total aún no se calcula.' });
      return;
    }

    const solicitud = this.construirSolicitud();
    this.pagando.set(true);
    this.errorPago.set(null);
    this.payment.pagar(solicitud).subscribe({
      next: (res) => {
        this.payment.guardarUltimaCompra(res);
        this.pagado.set(true);
        this.cart.vaciar();
        this.toast.exito(`¡Pago aprobado! Tu pedido ${res.codigoSeguimiento} fue registrado.`);
        this.router.navigate(['/pago-resultado'], { queryParams: { pedido: res.pedidoId }, replaceUrl: true });
      },
      error: (err) => this.alFallarPago(err),
    });
  }

  private construirSolicitud(): CheckoutRequest {
    const d = this.datos.getRawValue();
    const factura = d.tipoComprobante === 'FACTURA';
    const metodo = this.metodo();
    const t = this.pago.controls.tarjeta.getRawValue();
    const b = this.pago.controls.billetera.getRawValue();
    return {
      items: this.payment.itemsParaApi(this.cart.items()),
      cliente: {
        nombres: d.nombres.trim(),
        apellidos: d.apellidos.trim(),
        dni: d.dni.trim(),
        email: d.email.trim(),
        telefono: d.telefono.trim(),
      },
      envio: {
        direccion: d.direccion.trim(),
        distrito: d.distrito.trim(),
        provincia: d.provincia.trim() || null,
        departamento: d.departamento.trim() || null,
        referencia: d.referencia.trim() || null,
      },
      tipoComprobante: d.tipoComprobante,
      ruc: factura ? d.ruc.trim() : null,
      razonSocial: factura ? d.razonSocial.trim() : null,
      cuponCodigo: this.cart.cupon()?.codigo ?? null,
      pago: this.esTarjeta()
        ? {
            metodo,
            numeroTarjeta: t.numero.replace(/\D/g, ''),
            titular: t.titular.trim().toUpperCase(),
            vencimiento: t.vencimiento,
            cvv: t.cvv,
          }
        : { metodo, celular: b.celular, codigoAprobacion: b.codigo },
      idempotencyKey: this.idempotencyKey,
    };
  }

  private alFallarPago(err: { status?: number }): void {
    this.pagando.set(false);
    const status = err?.status ?? 0;
    if (status === 401) return; // El interceptor lleva al login con ?volver=/pago (la bolsa se conserva).
    const mensaje = mensajeError(err, 'No pudimos procesar el pago. Inténtalo de nuevo.');
    // 400/402/409: no se creó nada ni se cobró → nuevo intento con otra clave de idempotencia.
    if ([400, 402, 409].includes(status)) this.idempotencyKey = this.payment.generarIdempotencyKey();

    if (status === 402) {
      this.errorPago.set({ titulo: 'No se aprobó el pago', mensaje: `${mensaje} No se realizó ningún cobro: revisa los datos o prueba con otro medio de pago.` });
      this.pago.controls.tarjeta.controls.cvv.reset('');
      this.pago.controls.billetera.controls.codigo.reset('');
    } else if (status === 409) {
      this.errorPago.set({ titulo: 'Revisa tu bolsa', mensaje });
      this.reintentarCotizacion();
    } else if (status === 400) {
      const campos = erroresDeCampo(err);
      let enDatos = false;
      for (const [campoApi, texto] of Object.entries(campos)) {
        const nombre = CAMPOS_API[campoApi];
        const control = nombre ? this.datos.get(nombre) : null;
        if (control) {
          control.setErrors({ servidor: texto });
          control.markAsTouched();
          enDatos = true;
        }
      }
      this.errorPago.set({ titulo: 'Revisa tus datos', mensaje });
      if (enDatos) {
        this.errorPaso1.set(mensaje);
        this.paso.set(1);
        this.enfocarPrimerError();
        return;
      }
    } else {
      this.errorPago.set({ titulo: 'No pudimos completar el pago', mensaje });
    }
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('#error-pago')?.focus(), 30);
  }

  // ---------- Utilidades de vista ----------

  private enfocarPrimerError(): void {
    setTimeout(() => {
      const campo = this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid');
      campo?.focus();
    }, 30);
  }

  private irArriba(): void {
    setTimeout(() => this.host.nativeElement.querySelector('.lm-steps')?.scrollIntoView({ block: 'start' }), 0);
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}
