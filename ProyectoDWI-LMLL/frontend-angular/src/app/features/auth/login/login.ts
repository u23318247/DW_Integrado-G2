import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { GoogleIdentityService } from '../../../services/google-identity.service';
import { ThemeService } from '../../../services/theme.service';
import { ToastService } from '../../../services/toast.service';
import { destinoTrasLogin, mensajeError, rutaSegura } from '../../../shared/utils/cuenta.utils';

/** Texto amable para "Ingresa para continuar con …" según la página de `?volver=`. */
const DESTINOS: [RegExp, string][] = [
  [/^\/pago/, 'tu compra'],
  [/^\/mis-pedidos/, 'tus pedidos'],
  [/^\/admin/, 'el panel de administración'],
];

/**
 * Ingresar (`POST /api/auth/login` o Google). Al entrar vuelve a `?volver=`,
 * o al panel (personal) o al inicio (clientes).
 */
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: '../auth-layout.scss',
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private readonly google = inject(GoogleIdentityService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

  private readonly contenedorGoogle = viewChild<ElementRef<HTMLDivElement>>('botonGoogle');

  /** Página a la que se vuelve después de ingresar (solo rutas internas). */
  protected readonly volver = rutaSegura(this.params.get('volver'));
  protected readonly destino = DESTINOS.find(([r]) => this.volver && r.test(this.volver))?.[1] ?? null;
  /** La sesión se cerró porque venció el token (lo marca el interceptor). */
  protected readonly sesionVencida = this.auth.sesionExpirada();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: [this.params.get('email') ?? '', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly verPassword = signal(false);
  /** 'cargando' | 'listo' (botón de Google pintado) | 'no-disponible' | 'error' */
  protected readonly estadoGoogle = signal<'cargando' | 'listo' | 'no-disponible' | 'error'>('cargando');

  constructor() {
    afterNextRender(() => this.prepararGoogle());
  }

  protected mensajeCampo(campo: 'email' | 'password'): string | null {
    const c = this.form.controls[campo];
    if (!c.invalid || !c.touched) return null;
    if (c.hasError('required')) return campo === 'email' ? 'Ingresa tu correo.' : 'Ingresa tu contraseña.';
    if (c.hasError('email')) return 'Revisa el formato del correo (ej. nombre@correo.com).';
    return null;
  }

  protected ingresar(): void {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.enviando.set(true);
    this.error.set(null);
    this.auth.login({ username: email.trim(), password }).subscribe({
      next: () => this.alIngresar(),
      error: (err) => {
        this.enviando.set(false);
        this.error.set(mensajeError(err, 'No pudimos iniciar sesión. Inténtalo de nuevo.'));
        this.form.controls.password.reset('');
      },
    });
  }

  private alIngresar(): void {
    this.enviando.set(false);
    const nombre = this.auth.primerNombre();
    this.toast.exito(nombre ? `¡Hola, ${nombre}! Ingresaste a tu cuenta.` : 'Ingresaste a tu cuenta.');
    this.router.navigateByUrl(destinoTrasLogin(this.volver, this.auth.hasPanelAccess()), { replaceUrl: true });
  }

  // ---------- Google ----------

  private prepararGoogle(): void {
    const sub = this.google.obtenerConfig().subscribe(async (cfg) => {
      if (!cfg.enabled) {
        this.estadoGoogle.set('no-disponible');
        return;
      }
      const contenedor = this.contenedorGoogle()?.nativeElement;
      if (!contenedor) return;
      await this.google.renderButton(
        contenedor,
        cfg.clientId,
        (credential) => this.ingresarConGoogle(credential),
        () => this.estadoGoogle.set('error'),
      );
      if (this.estadoGoogle() === 'cargando') {
        this.estadoGoogle.set(contenedor.childElementCount ? 'listo' : 'error');
      }
    });
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  private ingresarConGoogle(credential: string): void {
    this.enviando.set(true);
    this.error.set(null);
    this.auth.loginConGoogle(credential).subscribe({
      next: () => this.alIngresar(),
      error: (err) => {
        this.enviando.set(false);
        this.error.set(mensajeError(err, 'No pudimos ingresar con Google. Usa tu correo y contraseña.'));
      },
    });
  }
}
