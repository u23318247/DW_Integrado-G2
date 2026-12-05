import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { ToastService } from '../../../services/toast.service';
import {
  PATRON_CELULAR,
  PATRON_DNI,
  coincidenContrasenas,
  destinoTrasLogin,
  erroresDeCampo,
  mensajeError,
  patronOpcional,
  rutaSegura,
} from '../../../shared/utils/cuenta.utils';

type Campo = 'nombre' | 'email' | 'telefono' | 'dni' | 'password' | 'confirmar';

const MENSAJES: Record<Campo, Record<string, string>> = {
  nombre: { required: 'Ingresa tu nombre.', maxlength: 'Máximo 60 caracteres.' },
  email: { required: 'Ingresa tu correo.', email: 'Revisa el formato del correo (ej. nombre@correo.com).', maxlength: 'Máximo 150 caracteres.' },
  telefono: { pattern: 'El celular debe tener 9 dígitos y empezar con 9.' },
  dni: { pattern: 'El DNI debe tener 8 dígitos.' },
  password: { required: 'Crea una contraseña.', minlength: 'Usa al menos 6 caracteres.', maxlength: 'Máximo 72 caracteres.' },
  confirmar: { required: 'Repite la contraseña.', noCoinciden: 'Las contraseñas no coinciden.' },
};

/** Formulario de registro (validación igual a `POST /api/auth/registro`). Exportado para pruebas. */
export function crearFormularioRegistro(fb: NonNullableFormBuilder) {
  return fb.group(
    {
      nombre: ['', [Validators.required, Validators.maxLength(60)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      telefono: ['', [patronOpcional(PATRON_CELULAR)]],
      dni: ['', [patronOpcional(PATRON_DNI)]],
      password: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(72)]],
      confirmar: ['', [Validators.required]],
    },
    { validators: coincidenContrasenas('password', 'confirmar') },
  );
}

/**
 * Crear cuenta (`POST /api/auth/registro`). El backend devuelve el token y la sesión
 * queda iniciada como cliente; luego se vuelve a `?volver=` o al inicio.
 */
@Component({
  selector: 'app-registro',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './registro.html',
  styleUrl: '../auth-layout.scss',
})
export class RegistroComponent {
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly volver = rutaSegura(inject(ActivatedRoute).snapshot.queryParamMap.get('volver'));
  protected readonly form = crearFormularioRegistro(inject(NonNullableFormBuilder));

  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);
  /** El correo ya existe (409): se ofrece ir a ingresar. */
  protected readonly correoRegistrado = signal(false);
  protected readonly verPassword = signal(false);

  protected mensajeCampo(campo: Campo): string | null {
    const c = this.form.controls[campo];
    if (!c.touched) return null;
    if (campo === 'confirmar' && !c.hasError('required') && this.form.hasError('noCoinciden')) {
      return MENSAJES.confirmar['noCoinciden'];
    }
    if (!c.errors) return null;
    if (c.errors['servidor']) return c.errors['servidor'];
    const tipo = Object.keys(c.errors)[0];
    return MENSAJES[campo][tipo] ?? 'Revisa este dato.';
  }

  protected crearCuenta(): void {
    if (this.enviando()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      setTimeout(() => document.querySelector<HTMLElement>('app-registro .ng-invalid.lm-input')?.focus(), 0);
      return;
    }
    const v = this.form.getRawValue();
    this.enviando.set(true);
    this.error.set(null);
    this.correoRegistrado.set(false);
    this.auth
      .registro({
        nombre: v.nombre.trim(),
        email: v.email.trim().toLowerCase(),
        password: v.password,
        telefono: v.telefono.trim() || undefined,
        dni: v.dni.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.toast.exito(`¡Bienvenido(a), ${this.auth.primerNombre() || 'a LMLL'}! Tu cuenta está lista.`);
          this.router.navigateByUrl(destinoTrasLogin(this.volver, false), { replaceUrl: true });
        },
        error: (err) => {
          this.enviando.set(false);
          this.correoRegistrado.set(err?.status === 409);
          this.error.set(mensajeError(err, 'No pudimos crear tu cuenta. Inténtalo de nuevo.'));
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
}
