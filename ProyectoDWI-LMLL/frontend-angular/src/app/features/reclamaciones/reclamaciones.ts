import { Component, ElementRef, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrderService } from '../../services/order.service';
import {
  ReclamacionConstancia,
  ReclamacionEstado,
  ReclamacionRequest,
  TipoDocumento,
} from '../../models/payment';
import { FechaLmllPipe } from '../../shared/ui';
import {
  PATRON_CODIGO_SEGUIMIENTO,
  erroresDeCampo,
  formatearFecha,
  mensajeError,
  normalizarCodigoSeguimiento,
  patronOpcional,
} from '../../shared/utils';

/** Formato del número según el tipo de documento (el backend acepta 8 a 12 letras o dígitos). */
const PATRON_DOCUMENTO: Record<TipoDocumento, RegExp> = {
  DNI: /^\d{8}$/,
  RUC: /^\d{11}$/,
  CE: /^[A-Za-z0-9]{8,12}$/,
  PASAPORTE: /^[A-Za-z0-9]{8,12}$/,
};

const AYUDA_DOCUMENTO: Record<TipoDocumento, string> = {
  DNI: 'El DNI tiene 8 dígitos.',
  RUC: 'El RUC tiene 11 dígitos.',
  CE: 'El carné de extranjería tiene de 8 a 12 letras o dígitos.',
  PASAPORTE: 'El pasaporte tiene de 8 a 12 letras o dígitos.',
};

/** Máximo del detalle en pantalla (deja espacio para la nota de menor de edad; la API admite 3000). */
export const MAX_DETALLE = 2800;

const MENSAJES: Record<string, Record<string, string>> = {
  nombresApellidos: { required: 'Ingresa tus nombres y apellidos.' },
  numeroDocumento: { required: 'Ingresa el número de documento.' },
  email: { required: 'Ingresa tu correo: ahí te enviaremos la respuesta.', email: 'Revisa el formato del correo.' },
  telefono: { pattern: 'Usa solo dígitos (de 6 a 15).' },
  nombreMenor: { required: 'Ingresa el nombre del menor de edad.' },
  descripcionBien: { required: 'Describe el producto o servicio.' },
  montoReclamado: { min: 'El monto no puede ser negativo.' },
  pedido: { pattern: 'Usa el formato LMLL-XXXXXXXX.' },
  detalleReclamo: { required: 'Cuéntanos qué pasó.', minlength: 'Escribe al menos 10 caracteres.' },
  pedidoConsumidor: { required: 'Indica qué solicitas a la tienda.' },
  declaracion: { required: 'Confirma que los datos son correctos.' },
};

/**
 * Libro de Reclamaciones virtual (Ley N.° 29571 y D.S. 011-2011-PCM): `POST /api/reclamaciones`.
 * Al enviar muestra la constancia con el número de reclamo. También consulta el estado de uno.
 */
@Component({
  selector: 'app-reclamaciones',
  imports: [ReactiveFormsModule, RouterLink, FechaLmllPipe],
  templateUrl: './reclamaciones.html',
  styleUrl: './reclamaciones.scss',
})
export class ReclamacionesComponent {
  private readonly orders = inject(OrderService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly maxDetalle = MAX_DETALLE;
  protected readonly hoy = formatearFecha(new Date().toISOString(), false);
  protected readonly ayudaDocumento = AYUDA_DOCUMENTO;

  protected readonly form = this.fb.group({
    tipo: ['RECLAMO' as 'RECLAMO' | 'QUEJA'],
    menorDeEdad: [false],
    nombreMenor: [{ value: '', disabled: true }, [Validators.required, Validators.maxLength(100)]],
    nombresApellidos: ['', [Validators.required, Validators.maxLength(150)]],
    tipoDocumento: ['DNI' as TipoDocumento],
    numeroDocumento: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(100)]],
    telefono: ['', [patronOpcional(/^\d{6,15}$/)]],
    direccion: ['', [Validators.maxLength(200)]],
    tipoBien: ['PRODUCTO' as 'PRODUCTO' | 'SERVICIO'],
    montoReclamado: [null as number | null, [Validators.min(0)]],
    descripcionBien: ['', [Validators.required, Validators.maxLength(200)]],
    pedido: ['', [patronOpcional(PATRON_CODIGO_SEGUIMIENTO)]],
    detalleReclamo: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(MAX_DETALLE)]],
    pedidoConsumidor: ['', [Validators.required, Validators.maxLength(2000)]],
    declaracion: [false, [Validators.requiredTrue]],
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly tipoDocumento = toSignal(this.form.controls.tipoDocumento.valueChanges, { initialValue: 'DNI' as TipoDocumento });
  protected readonly esMenor = toSignal(this.form.controls.menorDeEdad.valueChanges, { initialValue: false });

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Se intentó enviar con campos inválidos (el aviso desaparece cuando se corrigen). */
  protected readonly faltanDatos = signal(false);
  protected readonly constancia = signal<ReclamacionConstancia | null>(null);
  protected readonly tipoEnviado = signal<'RECLAMO' | 'QUEJA'>('RECLAMO');

  // Consulta de estado
  protected readonly codigoConsulta = signal('');
  protected readonly consultando = signal(false);
  protected readonly estadoConsulta = signal<ReclamacionEstado | null>(null);
  protected readonly errorConsulta = signal<string | null>(null);

  constructor() {
    const usuario = inject(AuthService).currentUser();
    if (usuario) {
      this.form.patchValue({ nombresApellidos: usuario.nombre.includes('@') ? '' : usuario.nombre, email: usuario.email });
    }
    const { tipoDocumento, numeroDocumento, menorDeEdad, nombreMenor } = this.form.controls;
    numeroDocumento.addValidators((c: AbstractControl): ValidationErrors | null => {
      const valor = String(c.value ?? '').trim();
      return !valor || PATRON_DOCUMENTO[tipoDocumento.value].test(valor) ? null : { documento: true };
    });
    tipoDocumento.valueChanges.subscribe(() => numeroDocumento.updateValueAndValidity());
    menorDeEdad.valueChanges.subscribe((menor) => (menor ? nombreMenor.enable() : nombreMenor.disable()));
  }

  protected longitud(campo: 'detalleReclamo' | 'pedidoConsumidor'): number {
    return (this.valores()[campo] ?? '').length;
  }

  protected mensaje(campo: string): string | null {
    const c = this.form.get(campo);
    if (!c || c.valid || c.disabled || !c.touched) return null;
    const errores = c.errors ?? {};
    if (errores['servidor']) return errores['servidor'];
    if (errores['documento']) return AYUDA_DOCUMENTO[this.form.controls.tipoDocumento.value];
    const tipo = Object.keys(errores)[0];
    if (tipo === 'maxlength') return `Máximo ${errores['maxlength'].requiredLength} caracteres.`;
    return MENSAJES[campo]?.[tipo] ?? 'Revisa este dato.';
  }

  protected enviar(): void {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.faltanDatos.set(true);
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.ng-invalid:not(form):not(fieldset)')?.focus(), 0);
      return;
    }
    const solicitud = this.construirSolicitud();
    this.enviando.set(true);
    this.error.set(null);
    this.orders.registrarReclamacion(solicitud).subscribe({
      next: (res) => {
        this.enviando.set(false);
        this.tipoEnviado.set(solicitud.tipo);
        this.constancia.set(res);
        setTimeout(() => {
          const el = this.host.nativeElement.querySelector<HTMLElement>('#constancia');
          el?.scrollIntoView({ block: 'start' });
          el?.focus();
        }, 0);
      },
      error: (err) => {
        this.enviando.set(false);
        this.error.set(mensajeError(err, 'No pudimos registrar tu reclamo. Inténtalo de nuevo.'));
        for (const [campo, texto] of Object.entries(erroresDeCampo(err))) {
          const control = this.form.get(campo);
          if (control) {
            control.setErrors({ servidor: texto });
            control.markAsTouched();
          }
        }
      },
    });
  }

  /** Arma el cuerpo de la API. El menor de edad y el pedido van dentro del texto (la API no tiene esos campos). */
  construirSolicitud(): ReclamacionRequest {
    const v = this.form.getRawValue();
    const pedido = normalizarCodigoSeguimiento(v.pedido);
    const descripcion = v.descripcionBien.trim() + (pedido ? ` (pedido ${pedido})` : '');
    const notaMenor = v.menorDeEdad
      ? `\n\n[Consumidor menor de edad: ${v.nombreMenor.trim()}. Presenta el reclamo su padre, madre o apoderado: ${v.nombresApellidos.trim()}.]`
      : '';
    const monto = v.montoReclamado === null || (v.montoReclamado as unknown) === '' ? null : Number(v.montoReclamado);
    return {
      tipo: v.tipo,
      tipoDocumento: v.tipoDocumento,
      numeroDocumento: v.numeroDocumento.trim().toUpperCase(),
      nombresApellidos: v.nombresApellidos.trim(),
      email: v.email.trim(),
      telefono: v.telefono.trim() || null,
      direccion: v.direccion.trim() || null,
      tipoBien: v.tipoBien,
      montoReclamado: monto !== null && Number.isFinite(monto) ? monto : null,
      descripcionBien: descripcion,
      detalleReclamo: v.detalleReclamo.trim() + notaMenor,
      pedidoConsumidor: v.pedidoConsumidor.trim(),
    };
  }

  protected nuevo(): void {
    this.constancia.set(null);
    this.form.reset();
    this.form.patchValue({ tipo: 'RECLAMO', tipoDocumento: 'DNI', tipoBien: 'PRODUCTO' });
    window.scrollTo({ top: 0 });
  }

  protected imprimir(): void {
    window.print();
  }

  // ---------- Consultar estado ----------

  protected consultar(evento: Event): void {
    evento.preventDefault();
    const codigo = this.codigoConsulta().trim().toUpperCase();
    if (!/^(REC|QUE)-\d{4}-\d{3,}$/.test(codigo)) {
      this.errorConsulta.set('Usa el formato REC-2026-00001 o QUE-2026-00001.');
      return;
    }
    this.consultando.set(true);
    this.errorConsulta.set(null);
    this.estadoConsulta.set(null);
    this.orders.consultarReclamacion(codigo).subscribe({
      next: (r) => {
        this.consultando.set(false);
        this.estadoConsulta.set(r);
      },
      error: (err) => {
        this.consultando.set(false);
        this.errorConsulta.set(err?.status === 404 ? `No encontramos el reclamo ${codigo}.` : mensajeError(err));
      },
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected etiquetaEstado(estado: string): string {
    return ({ PENDIENTE: 'Pendiente', EN_REVISION: 'En revisión', ATENDIDO: 'Atendido' } as Record<string, string>)[estado] ?? estado;
  }
}
