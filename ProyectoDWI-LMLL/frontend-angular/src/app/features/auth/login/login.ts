import { Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { CartService } from '../../../services/cart.service';
import { GoogleIdentityService } from '../../../services/google-identity.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="container py-5">
      <div class="auth-card mx-auto p-4 p-md-5">
        <div class="text-center mb-4">
          <span class="badge-brand mb-2 d-inline-block">LMLL</span>
          <h1 class="brand-font text-white h2 mb-1">Iniciar Sesión</h1>
          <p class="text-muted small mb-0">Accede con Google o con tu correo electrónico</p>
        </div>

        @if (errorMensaje()) {
          <div class="alert alert-danger py-2 px-3 small mb-3">
            <i class="bi bi-exclamation-triangle-fill me-2"></i>{{ errorMensaje() }}
          </div>
        }

        <div class="mb-3">
          @if (googleAutenticando()) {
            <div class="text-center py-2 text-warning small">
              <div class="spinner-border spinner-border-sm me-2" role="status"></div>
              Verificando cuenta de Google...
            </div>
          } @else if (googleHabilitado()) {
            @if (googleCargando()) {
              <div class="text-center py-2 text-muted small">
                <div class="spinner-border spinner-border-sm me-2" role="status"></div>
                Cargando Google Sign-In...
              </div>
            }
            <div #googleLoginBtn class="d-flex justify-content-center"></div>
          } @else {
            <div class="alert alert-warning py-2 px-3 small mb-0">
              <i class="bi bi-gear-fill me-1"></i>
              Google Sign-In requiere configurar <code>GOOGLE_CLIENT_ID</code> en el backend.
            </div>
          }
        </div>

        <div class="auth-divider my-4">
          <span>o con tu correo</span>
        </div>

        <form (ngSubmit)="iniciarSesion()" class="d-flex flex-column gap-3">
          <div>
            <label class="form-label text-light small fw-semibold">Correo electrónico</label>
            <input
              type="email"
              name="username"
              [(ngModel)]="username"
              class="form-control auth-input"
              placeholder="ejemplo@correo.com"
              required />
          </div>

          <div>
            <label class="form-label text-light small fw-semibold">Contraseña</label>
            <input
              type="password"
              name="password"
              [(ngModel)]="password"
              class="form-control auth-input"
              placeholder="••••••••"
              required />
          </div>

          <button type="submit" class="btn btn-brand w-100 py-2 mt-2" [disabled]="cargando()">
            @if (cargando()) {
              <span class="spinner-border spinner-border-sm me-2" role="status"></span>
              Ingresando...
            } @else {
              <i class="bi bi-box-arrow-in-right me-1"></i> Ingresar
            }
          </button>
        </form>

        <div class="text-center mt-4 small text-muted">
          ¿No tienes una cuenta?
          <a routerLink="/auth/registro" class="text-warning fw-semibold text-decoration-none">Regístrate aquí</a>
        </div>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; min-height: 70vh; }
    .auth-card {
      max-width: 440px;
      background: #18191e;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
    }
    .badge-brand {
      background: #d4af37;
      color: #000;
      font-weight: 800;
      font-size: 0.78rem;
      padding: 4px 10px;
      border-radius: 6px;
      letter-spacing: 1px;
    }
    .auth-input {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.14);
      color: #fff;
      padding: 10px 12px;
    }
    .auth-input:focus {
      background: rgba(255, 255, 255, 0.08);
      border-color: #d4af37;
      box-shadow: 0 0 0 3px rgba(212, 175, 55, 0.2);
      color: #fff;
    }
    .auth-divider {
      display: flex;
      align-items: center;
      color: #8e8e93;
      font-size: 0.78rem;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .auth-divider::before, .auth-divider::after {
      content: '';
      flex: 1;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    }
    .auth-divider span {
      padding: 0 12px;
    }
  `]
})
export class LoginComponent implements OnInit {
  private authService = inject(AuthService);
  private cartService = inject(CartService);
  private googleIdentity = inject(GoogleIdentityService);
  private router = inject(Router);

  @ViewChild('googleLoginBtn') googleLoginBtn?: ElementRef<HTMLDivElement>;

  username = '';
  password = '';
  cargando = signal(false);
  googleCargando = signal(true);
  googleAutenticando = signal(false);
  googleHabilitado = signal(true);
  errorMensaje = signal('');

  ngOnInit(): void {
    this.googleIdentity.obtenerConfig().subscribe((cfg) => {
      if (!cfg.enabled || !cfg.clientId) {
        this.googleHabilitado.set(false);
        this.googleCargando.set(false);
        return;
      }

      this.googleHabilitado.set(true);
      setTimeout(async () => {
        const container = this.googleLoginBtn?.nativeElement;
        if (!container) {
          this.googleCargando.set(false);
          return;
        }
        await this.googleIdentity.renderButton(
          container,
          cfg.clientId,
          (credential) => this.autenticarConGoogle(credential),
          (err) => {
            this.errorMensaje.set(err);
            this.googleCargando.set(false);
          }
        );
        this.googleCargando.set(false);
      }, 0);
    });
  }

  iniciarSesion(): void {
    if (!this.username.trim() || !this.password) {
      this.errorMensaje.set('Completa tu correo y contraseña.');
      return;
    }
    this.cargando.set(true);
    this.errorMensaje.set('');

    this.authService.login({ username: this.username.trim(), password: this.password }).subscribe({
      next: () => {
        this.cargando.set(false);
        this.cartService.mensajeToast.set('Sesión iniciada correctamente');
        this.redirigirSegunRol();
      },
      error: (err) => {
        this.cargando.set(false);
        this.errorMensaje.set(err?.error?.error || 'Usuario o contraseña incorrectos.');
      }
    });
  }

  private autenticarConGoogle(credential: string): void {
    this.googleAutenticando.set(true);
    this.errorMensaje.set('');

    this.authService.loginConGoogle(credential).subscribe({
      next: (res) => {
        this.googleAutenticando.set(false);
        const primerNombre = (res.username || 'Usuario').split(' ')[0];
        this.cartService.mensajeToast.set(`¡Bienvenido(a), ${primerNombre}! Sesión iniciada con Google`);
        this.redirigirSegunRol();
      },
      error: (err) => {
        this.googleAutenticando.set(false);
        this.errorMensaje.set(err?.error?.error || 'No se pudo iniciar sesión con Google.');
      }
    });
  }

  private redirigirSegunRol(): void {
    this.router.navigate([this.authService.hasPanelAccess() ? '/admin/dashboard' : '/']);
  }
}
