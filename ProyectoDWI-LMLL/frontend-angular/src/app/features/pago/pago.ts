import {
  Component,
  OnInit,
  OnDestroy,
  inject,
  signal,
  computed,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  FormBuilder,
  FormGroup,
  Validators,
  ReactiveFormsModule,
  AbstractControl,
} from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject, takeUntil, debounceTime, distinctUntilChanged, switchMap, of, catchError, Observable } from 'rxjs';

import { CartService } from '../../services/cart.service';
import { AuthService } from '../../services/auth.service';
import { PaymentService } from '../../services/payment.service';
import { environment } from '../../../environments/environment';
import { CartItem } from '../../models/cart.model';
import {
  PaymentMethod,
  ComprobanteType,
  CheckoutClienteData,
  CheckoutItem,
  CheckoutRequest,
  PagoResultado,
  PAGO_CONSTANTS,
  getPaymentMethodLabel,
} from '../../models/payment';

@Component({
  selector: 'app-pago',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './pago.html',
  styleUrl: './pago.scss',
})
export class PagoComponent implements OnInit, OnDestroy {
  protected readonly fb = inject(FormBuilder);
  protected readonly router = inject(Router);
  protected readonly route = inject(ActivatedRoute);
  protected readonly cartService = inject(CartService);
  protected readonly authService = inject(AuthService);
  protected readonly paymentService = inject(PaymentService);
  private readonly http = inject(HttpClient);
  private readonly destroy$ = new Subject<void>();

  /** Helper para template: label del método de pago */
  protected readonly getPaymentMethodLabel = getPaymentMethodLabel;

  // ==================== ESTADO REACTIVO ====================

  /** Formulario reactivo principal */
  checkoutForm!: FormGroup;

  /** Items del carrito (signal del CartService) */
  cartItems = this.cartService.items;

  /** Totales calculados */
  subtotal = this.cartService.subtotal;
  igv = this.cartService.igv;
  total = this.cartService.total;

  /** Estado de carga */
  loading = signal(false);
  submitting = signal(false);

  /** Errores */
  error = signal<string | null>(null);
  formErrors = signal<Record<string, string>>({});

  /** Paso actual del checkout */
  currentStep = signal<'datos' | 'pago' | 'confirmacion'>('datos');

  /** Método de pago seleccionado */
  selectedPaymentMethod = signal<PaymentMethod>('TARJETA_CREDITO');

  /** Datos para Yape/Plin QR */
  yapeQrData = signal<{ qrUrl: string; codigoOperacion: string; expiraEn: number } | null>(null);
  yapePollingActive = signal(false);
  yapeCountdown = signal(0);

  /** ID de idempotencia para prevenir doble cobro */
  idempotencyKey = signal<string>('');

  /** Usuario autenticado (para pre-llenar formulario) */
  currentUser = this.authService.currentUser;

  /** Indica si hay items en el carrito */
  hasItems = computed(() => this.cartItems().length > 0);

  /** Total formateado */
  totalFormatted = computed(() => `S/ ${this.total().toFixed(2)}`);

  /** Métodos de pago disponibles */
  paymentMethods: { value: PaymentMethod; label: string; icon: string; description: string }[] = [
    {
      value: 'TARJETA_CREDITO',
      label: 'Tarjeta de Crédito / Débito',
      icon: '💳',
      description: 'Procesado por PayU (Visa, Mastercard, Amex, Diners)',
    },
    {
      value: 'YAPE',
      label: 'Yape',
      icon: '📱',
      description: 'Paga escaneando el código QR desde la app Yape',
    },
    {
      value: 'PLIN',
      label: 'Plin',
      icon: '📱',
      description: 'Paga escaneando el código QR desde la app Plin',
    },
  ];

  // ==================== CICLO DE VIDA ====================

  ngOnInit(): void {
    this.initForm();
    this.initIdempotencyKey();
    this.prefillUserData();
    this.checkCartEmpty();
    this.subscribeToFormChanges();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.stopYapePolling();
  }

  // ==================== INICIALIZACIÓN ====================

  private initForm(): void {
    this.checkoutForm = this.fb.group({
      // Datos personales
      dni: ['', [Validators.required, Validators.pattern(/^\d{8}$/)]],
      nombres: ['', [Validators.required, Validators.minLength(2)]],
      apellidos: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      telefono: ['', [Validators.required, Validators.pattern(/^9\d{8}$/)]],

      // Dirección
      direccion: ['', [Validators.required, Validators.minLength(10)]],
      distrito: ['', Validators.required],
      provincia: ['', Validators.required],
      departamento: ['', Validators.required],
      referencia: [''],

      // Tipo de comprobante
      tipoComprobante: ['BOLETA' as ComprobanteType, Validators.required],
      ruc: [''],
      razonSocial: [''],

      // Términos
      terminos: [false, Validators.requiredTrue],
    });

    // Validación condicional para RUC/Razón Social si es FACTURA
    this.checkoutForm.get('tipoComprobante')?.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe((tipo) => {
        const rucControl = this.checkoutForm.get('ruc');
        const razonControl = this.checkoutForm.get('razonSocial');
        if (tipo === 'FACTURA') {
          rucControl?.setValidators([Validators.required, Validators.pattern(/^\d{11}$/)]);
          razonControl?.setValidators([Validators.required, Validators.minLength(3)]);
        } else {
          rucControl?.clearValidators();
          razonControl?.clearValidators();
        }
        rucControl?.updateValueAndValidity();
        razonControl?.updateValueAndValidity();
      });
  }

  private initIdempotencyKey(): void {
    this.idempotencyKey.set(this.paymentService.generarIdempotencyKey());
  }

  private prefillUserData(): void {
    const user = this.currentUser();
    if (user) {
      // El modelo UsuarioInfo tiene 'nombre' (singular) y opcionalmente 'apellidos'
      this.checkoutForm.patchValue({
        dni: user.dni || '',
        nombres: user.nombre || '', // Campo se llama 'nombre' en el modelo
        apellidos: user.apellidos || '',
        email: user.email || '',
        telefono: user.telefono || '',
        direccion: user.direccion || '',
        distrito: user.distrito || '',
        provincia: user.provincia || '',
        departamento: user.departamento || '',
      });
    }
  }

  private checkCartEmpty(): void {
    if (!this.hasItems()) {
      this.error.set('Tu carrito está vacío. Agrega productos antes de continuar.');
      setTimeout(() => this.router.navigate(['/carrito']), 3000);
    }
  }

  private subscribeToFormChanges(): void {
    // Auto-consulta DNI (RENIEC) cuando se completa el campo
    this.checkoutForm.get('dni')?.valueChanges
      .pipe(
        takeUntil(this.destroy$),
        debounceTime(800),
        distinctUntilChanged(),
        switchMap((dni) => {
          if (dni && dni.length === 8) {
            return this.consultarDni(dni);
          }
          return of(null);
        })
      )
      .subscribe((data) => {
        if (data) {
          this.checkoutForm.patchValue({
            nombres: data.nombres || '',
            apellidos: `${data.apellidoPaterno || ''} ${data.apellidoMaterno || ''}`.trim(),
          });
        }
      });

    // Validación en tiempo real
    this.checkoutForm.valueChanges
      .pipe(takeUntil(this.destroy$), debounceTime(300))
      .subscribe(() => this.validateForm());
  }

  // ==================== CONSULTAS EXTERNAS ====================

  /** Consulta DNI en RENIEC (vía backend proxy) */
  private consultarDni(dni: string): Observable<any> {
    return this.http.get(`${environment.apiBaseUrl}/consulta/dni/${dni}`).pipe(
      catchError((err) => {
        console.warn('Error consultando DNI:', err);
        return of(null);
      })
    );
  }

  // ==================== VALIDACIÓN ====================

  private validateForm(): void {
    const errors: Record<string, string> = {};
    const form = this.checkoutForm;

    Object.keys(form.controls).forEach((key) => {
      const control = form.get(key);
      if (control?.invalid && (control.dirty || control.touched)) {
        errors[key] = this.getErrorMessage(key, control);
      }
    });

    this.formErrors.set(errors);
  }

  private getErrorMessage(field: string, control: AbstractControl): string {
    if (control.errors?.['required']) return 'Este campo es obligatorio';
    if (control.errors?.['email']) return 'Email inválido';
    if (control.errors?.['pattern']) {
      if (field === 'dni') return 'DNI debe tener 8 dígitos';
      if (field === 'ruc') return 'RUC debe tener 11 dígitos';
      if (field === 'telefono') return 'Teléfono debe ser 9 dígitos empezando en 9';
    }
    if (control.errors?.['minlength']) return `Mínimo ${control.errors['minlength'].requiredLength} caracteres`;
    return 'Campo inválido';
  }

  /** Verifica si el formulario de datos es válido */
  isDatosValido(): boolean {
    const requiredFields = ['dni', 'nombres', 'apellidos', 'email', 'telefono', 'direccion', 'distrito', 'provincia', 'departamento', 'tipoComprobante', 'terminos'];
    const invalid = requiredFields.some((f) => this.checkoutForm.get(f)?.invalid);
    if (this.checkoutForm.get('tipoComprobante')?.value === 'FACTURA') {
      return !invalid && !this.checkoutForm.get('ruc')?.invalid && !this.checkoutForm.get('razonSocial')?.invalid;
    }
    return !invalid;
  }

  // ==================== NAVEGACIÓN PASOS ====================

  nextStep(): void {
    if (this.currentStep() === 'datos') {
      if (!this.isDatosValido()) {
        this.markFormGroupTouched();
        this.error.set('Por favor completa todos los campos obligatorios');
        return;
      }
      this.currentStep.set('pago');
      this.error.set(null);
    } else if (this.currentStep() === 'pago') {
      this.currentStep.set('confirmacion');
    }
  }

  prevStep(): void {
    if (this.currentStep() === 'pago') this.currentStep.set('datos');
    else if (this.currentStep() === 'confirmacion') this.currentStep.set('pago');
  }

  private markFormGroupTouched(): void {
    Object.values(this.checkoutForm.controls).forEach((control) => {
      control.markAsTouched();
      control.markAsDirty();
    });
  }

  // ==================== SELECCIÓN MÉTODO DE PAGO ====================

  selectPaymentMethod(method: PaymentMethod): void {
    this.selectedPaymentMethod.set(method);
    this.yapeQrData.set(null);
    this.stopYapePolling();
  }

  // ==================== PROCESAMIENTO DE PAGO ====================

  /** Inicia el proceso de pago según el método seleccionado */
  procesarPago(): void {
    if (this.submitting()) return;
    this.submitting.set(true);
    this.error.set(null);

    const formValue = this.checkoutForm.value;
    const clienteData: CheckoutClienteData = {
      dni: formValue.dni,
      nombres: formValue.nombres,
      apellidos: formValue.apellidos,
      email: formValue.email,
      telefono: formValue.telefono,
      direccion: formValue.direccion,
      distrito: formValue.distrito,
      provincia: formValue.provincia,
      departamento: formValue.departamento,
      referencia: formValue.referencia,
      tipoComprobante: formValue.tipoComprobante,
      ruc: formValue.ruc || undefined,
      razonSocial: formValue.razonSocial || undefined,
    };

    const items: CheckoutItem[] = this.cartItems().map((item) => ({
      productoId: item.productoId!,
      productoDetalleId: item.sku ? undefined : item.productoId,
      nombre: item.nombre,
      precio: item.precio,
      cantidad: item.cantidad,
      talla: item.talla,
      color: item.color,
      sku: item.sku,
    }));

    const checkoutRequest: CheckoutRequest = {
      cliente: clienteData,
      items,
      metodoPago: this.selectedPaymentMethod(),
      total: this.total(),
      idempotencyKey: this.idempotencyKey(),
    };

    // Validar monto mínimo
    const montoValidacion = this.paymentService.validarMontoPayU(this.total());
    if (!montoValidacion.valido) {
      this.error.set(montoValidacion.mensaje || 'Monto inválido');
      this.submitting.set(false);
      return;
    }

    // Procesar según método
    switch (this.selectedPaymentMethod()) {
      case 'TARJETA_CREDITO':
      case 'TARJETA_DEBITO':
        this.procesarPayU(checkoutRequest);
        break;
      case 'YAPE':
      case 'PLIN':
        this.procesarYapePlin(checkoutRequest);
        break;
      default:
        this.error.set('Método de pago no soportado');
        this.submitting.set(false);
    }
  }

  /** Procesa pago con PayU (redirige a Thymeleaf actual) */
  private procesarPayU(request: CheckoutRequest): void {
    // Usa el endpoint Thymeleaf existente /pago/procesar-local
    const params = this.paymentService.construirParamsPayUThymeleaf(
      {
        dni: request.cliente.dni,
        nombres: request.cliente.nombres,
        apellidos: request.cliente.apellidos,
        email: request.cliente.email,
        telefono: request.cliente.telefono,
        direccion: request.cliente.direccion,
        distrito: request.cliente.distrito,
        provincia: request.cliente.provincia,
        departamento: request.cliente.departamento,
        tipoComprobante: request.cliente.tipoComprobante,
        ruc: request.cliente.ruc,
        razonSocial: request.cliente.razonSocial,
      },
      request.total,
      request.idempotencyKey
    );

    // Redirige vía formulario auto-submit
    this.paymentService.redirectToPayUThymeleaf(params);
    // No hay loading porque navegamos fuera de la SPA
  }

  /** Procesa pago con Yape/Plin (muestra QR + polling) */
  private procesarYapePlin(request: CheckoutRequest): void {
    const metodoYapePlin = request.metodoPago as 'YAPE' | 'PLIN';
    this.paymentService.crearIntentoYapePlin(request.total, metodoYapePlin)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (response) => {
          const qrUrl = this.paymentService.generarQrUrl(response.qrPayload);
          this.yapeQrData.set({
            qrUrl,
            codigoOperacion: response.codigoOperacion,
            expiraEn: response.expiraEnSegundos,
          });
          this.yapeCountdown.set(response.expiraEnSegundos);
          this.startYapePolling(response.codigoOperacion);
          this.currentStep.set('confirmacion'); // Muestra QR en paso confirmación
          this.submitting.set(false);
        },
        error: (err) => {
          console.error('Error creando intento Yape/Plin:', err);
          this.error.set('No se pudo generar el código QR. Inténtalo de nuevo.');
          this.submitting.set(false);
        },
      });
  }

  /** Inicia polling del estado de pago Yape/Plin */
  private startYapePolling(codigoOperacion: string): void {
    this.yapePollingActive.set(true);
    const intervalMs = this.paymentService.getYapePlinConfig().pollingIntervalMs;
    const maxAttempts = this.paymentService.getYapePlinConfig().pollingMaxAttempts;

    let attempts = 0;
    const poll = () => {
      if (!this.yapePollingActive() || attempts >= maxAttempts) {
        this.stopYapePolling();
        if (attempts >= maxAttempts) {
          this.error.set('El código QR ha expirado. Genera uno nuevo.');
        }
        return;
      }

      this.paymentService.consultarEstadoYapePlin(codigoOperacion)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (estado) => {
            attempts++;
            if (estado.estado === 'APROBADO') {
              this.stopYapePolling();
              this.onPagoExitoso(estado);
            } else if (estado.estado === 'RECHAZADO' || estado.estado === 'ERROR') {
              this.stopYapePolling();
              this.error.set(`Pago ${estado.estado.toLowerCase()}. Inténtalo de nuevo.`);
            } else {
              // PENDIENTE - continuar polling
              this.yapeCountdown.set(Math.max(0, this.yapeQrData()?.expiraEn || 0 - attempts * (intervalMs / 1000)));
              setTimeout(poll, intervalMs);
            }
          },
          error: () => {
            attempts++;
            setTimeout(poll, intervalMs);
          },
        });
    };

    poll();
  }

  private stopYapePolling(): void {
    this.yapePollingActive.set(false);
  }

  /** Callback cuando el pago Yape/Plin es exitoso */
  private onPagoExitoso(estado: any): void {
    // Navegar a página de resultado con parámetros simulados
    const resultado: PagoResultado = {
      exito: true,
      estado: 'APROBADO',
      mensaje: '¡Pago aprobado! Tu pedido ha sido confirmado.',
      ventaId: 0, // Se obtendrá del backend en página resultado
      metodoPago: this.selectedPaymentMethod(),
      monto: this.total(),
      fecha: new Date().toISOString(),
    };
    // Guardar en sessionStorage para la página de resultado
    sessionStorage.setItem('pagoResultado', JSON.stringify(resultado));
    this.router.navigate(['/pago-resultado'], { queryParams: { estado: 'EXITOSO' } });
  }

  // ==================== ACCIONES SECUNDARIAS ====================

  /** Genera un nuevo código QR para Yape/Plin */
  regenerarQr(): void {
    this.yapeQrData.set(null);
    this.procesarPago();
  }

  /** Cancela el proceso y vuelve al carrito */
  cancelar(): void {
    this.stopYapePolling();
    this.router.navigate(['/carrito']);
  }

  /** Confirma el pedido en el paso final */
  confirmarPedido(): void {
    // Para PayU ya se redirigió, para Yape/Plin ya se hizo polling
    // Este botón es solo para mostrar resumen final
    this.procesarPago();
  }

  // ==================== HELPERS TEMPLATE ====================

  getFieldError(field: string): string | null {
    return this.formErrors()[field] || null;
  }

  isFieldInvalid(field: string): boolean {
    const control = this.checkoutForm.get(field);
    return !!(control?.invalid && (control.dirty || control.touched));
  }

  formatCountdown(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  getProgressPercentage(): number {
    const steps = ['datos', 'pago', 'confirmacion'];
    return ((steps.indexOf(this.currentStep()) + 1) / steps.length) * 100;
  }
}