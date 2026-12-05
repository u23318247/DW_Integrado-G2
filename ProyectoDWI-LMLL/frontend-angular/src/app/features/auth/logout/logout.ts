import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { GoogleIdentityService } from '../../../services/google-identity.service';
import { PaymentService } from '../../../services/payment.service';
import { ToastService } from '../../../services/toast.service';

/**
 * Cerrar sesión: borra el token (y avisa a `POST /api/auth/logout`), olvida la última
 * compra de esta pestaña y vuelve al inicio con un aviso. El menú de cuenta enlaza aquí.
 */
@Component({
  selector: 'app-logout',
  template: `
    <div class="container lm-logout" role="status">
      <span class="lm-spinner lm-spinner--lg" aria-hidden="true"></span>
      <p>Cerrando sesión…</p>
    </div>
  `,
  styles: `
    .lm-logout {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--lm-space-3);
      padding-block: var(--lm-space-9);
      color: var(--lm-text-muted);
    }
  `,
})
export class LogoutComponent {
  constructor() {
    const auth = inject(AuthService);
    const toast = inject(ToastService);
    const router = inject(Router);
    const teniaSesion = auth.isLoggedIn();

    auth.logout();
    inject(GoogleIdentityService).disableAutoSelect();
    inject(PaymentService).borrarUltimaCompra();

    toast.info(teniaSesion ? 'Cerraste sesión. ¡Vuelve pronto!' : 'No tenías una sesión iniciada.');
    // Se navega cuando termina la navegación actual (la que trajo a /auth/logout).
    setTimeout(() => router.navigateByUrl('/', { replaceUrl: true }));
  }
}
