import { Component, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AppHeader } from './shared/app-header/app-header';
import { AppFooter } from './shared/app-footer/app-footer';
import { CartDrawer } from './features/cart-drawer/cart-drawer';
import { ToastsComponent } from './shared/ui';
import { ThemeService } from './services/theme.service';

const esRutaPanel = (ruta: string) => ruta === '/admin' || ruta.startsWith('/admin/');

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, AppHeader, AppFooter, CartDrawer, ToastsComponent],
  templateUrl: './app.html',
})
export class App {
  // Se inyecta aquí para aplicar el tema guardado desde el arranque.
  protected readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  private rutaAnterior = '';
  /** En /admin el panel tiene su propio layout: se ocultan el header, el footer y la bolsa de la tienda. */
  protected readonly enPanel = signal(esRutaPanel(this.document.location?.pathname ?? ''));

  constructor() {
    // Al cambiar de página se vuelve arriba; al cambiar solo los query params
    // (filtros del catálogo) se mantiene la posición.
    inject(Router)
      .events.pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        const ruta = e.urlAfterRedirects.split(/[?#]/)[0];
        this.enPanel.set(esRutaPanel(ruta));
        if (ruta !== this.rutaAnterior) this.document.defaultView?.scrollTo({ top: 0, left: 0 });
        this.rutaAnterior = ruta;
      });
  }

  /** Con <base href="/"> un "#ancla" navegaría al inicio: se enfoca el <main> a mano. */
  protected saltarAlContenido(evento: Event): void {
    evento.preventDefault();
    this.document.getElementById('contenido')?.focus();
  }
}
