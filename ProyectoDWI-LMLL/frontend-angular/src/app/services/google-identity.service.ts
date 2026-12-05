import { Injectable, NgZone, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, catchError, map, of } from 'rxjs';
import { AuthService } from './auth.service';
import { GoogleAuthConfig } from '../models/auth.model';


interface GoogleAccountsId {
  initialize(config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    context?: string;
    ux_mode?: string;
    auto_select?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: string;
      theme?: string;
      size?: string;
      text?: string;
      shape?: string;
      logo_alignment?: string;
      locale?: string;
      width?: number;
    }
  ): void;
  disableAutoSelect(): void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

@Injectable({
  providedIn: 'root'
})
export class GoogleIdentityService {
  private authService = inject(AuthService);
  private ngZone = inject(NgZone);
  private platformId = inject(PLATFORM_ID);

  /**
   * Configuración de `GET /api/auth/google/config`. Si el backend no tiene
   * GOOGLE_CLIENT_ID (o no responde) el acceso con Google queda deshabilitado:
   * el backend respondería 503 a cualquier intento.
   */
  obtenerConfig(): Observable<GoogleAuthConfig> {
    return this.authService.obtenerConfigGoogle().pipe(
      map((cfg) => {
        const clientId = (cfg?.clientId || '').trim();
        return { enabled: Boolean(cfg?.enabled && clientId), clientId };
      }),
      catchError(() => of({ enabled: false, clientId: '' })),
    );
  }

  async renderButton(
    container: HTMLElement,
    clientId: string,
    onCredential: (credential: string) => void,
    onError?: (mensaje: string) => void
  ): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    const gsi = await this.esperarScriptGoogle();
    if (!gsi) {
      onError?.('No se pudo cargar Google Identity Services. Verifica tu conexión a internet.');
      return;
    }

    gsi.initialize({
      client_id: clientId,
      context: 'signin',
      ux_mode: 'popup',
      auto_select: false,
      callback: (response) => {
        this.ngZone.run(() => {
          if (response?.credential) {
            onCredential(response.credential);
          } else {
            onError?.('No se recibió la credencial de Google.');
          }
        });
      }
    });

    container.innerHTML = '';
    const width = Math.max(220, Math.min(container.clientWidth || 320, 400));
    gsi.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      logo_alignment: 'left',
      locale: 'es',
      width
    });
  }

  disableAutoSelect(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      window.google?.accounts?.id?.disableAutoSelect();
    } catch {
      // Sin acción si el script de Google no está cargado
    }
  }

  private esperarScriptGoogle(): Promise<GoogleAccountsId | null> {
    if (window.google?.accounts?.id) {
      return Promise.resolve(window.google.accounts.id);
    }

    let fallo = false;
    const existingScript = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      // Sin internet o bloqueado: se deja de esperar y la página sigue con el correo.
      script.onerror = () => {
        fallo = true;
        script.remove();
      };
      document.head.appendChild(script);
    }

    return new Promise((resolve) => {
      const started = Date.now();
      const timer = window.setInterval(() => {
        if (window.google?.accounts?.id) {
          window.clearInterval(timer);
          resolve(window.google.accounts.id);
          return;
        }
        if (fallo || Date.now() - started > 8000) {
          window.clearInterval(timer);
          resolve(null);
        }
      }, 80);
    });
  }
}
