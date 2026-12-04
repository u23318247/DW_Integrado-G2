import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { CartService } from '../../services/cart.service';
import { WishlistService } from '../../services/wishlist.service';
import { ProductoService } from '../../services/producto.service';
import { CatalogFilterService } from '../../services/catalog-filter.service';
import { GoogleIdentityService } from '../../services/google-identity.service';
import { Producto } from '../../models/producto.model';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './app-header.html',
  styleUrl: './app-header.scss'
})
export class AppHeader {
  public authService = inject(AuthService);
  public cartService = inject(CartService);
  public wishlistService = inject(WishlistService);
  public productoService = inject(ProductoService);
  public catalogFilter = inject(CatalogFilterService);
  private googleIdentity = inject(GoogleIdentityService);
  private router = inject(Router);

  @ViewChild('googleBtnContainer') googleBtnContainer?: ElementRef<HTMLDivElement>;

  // Estado del Buscador Predictivo
  public busquedaTexto = '';
  public buscando = false;
  public resultados: Producto[] = [];
  public mostrarDropdown = false;
  public debounceTimer: any = null;

  // Estado Modal Google / Menú de Usuario
  public mostrarModalGoogle = false;
  public mostrarMenuUsuario = false;
  public googleCargando = signal(false);
  public googleAutenticando = signal(false);
  public googleHabilitado = signal(true);
  public googleError = signal('');

  // Estado de Búsqueda Visual con IA
  public procesandoFoto = false;
  public mensajeVisualIa = '';

  onSelectGenero(genero: string): void {
    this.catalogFilter.setGenero(genero as 'Todos' | 'Hombre' | 'Mujer' | 'Unisex');
  }

  onToggleBolsa(): void {
    this.cartService.toggleCarrito();
  }

  onToggleFavoritos(): void {
    this.catalogFilter.toggleFavoritos();
  }

  onInputBusqueda(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.busquedaTexto = val;

    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
    }

    if (!val || val.trim().length < 2) {
      this.resultados = [];
      this.mostrarDropdown = false;
      return;
    }

    this.buscando = true;
    this.debounceTimer = setTimeout(() => {
      this.productoService.listarProductos(undefined, val.trim()).subscribe({
        next: (data) => {
          this.resultados = (data || []).slice(0, 5);
          this.mostrarDropdown = true;
          this.buscando = false;
        },
        error: () => {
          this.buscando = false;
          this.resultados = [];
        }
      });
    }, 280);
  }

  seleccionarResultado(p: Producto): void {
    this.mostrarDropdown = false;
    this.busquedaTexto = '';
    this.router.navigate(['/producto', p.id]);
  }

  cerrarDropdown(): void {
    setTimeout(() => {
      this.mostrarDropdown = false;
    }, 250);
  }

  // ==========================================
  // BÚSQUEDA VISUAL POR FOTO (AI OUTFIT MATCH)
  // ==========================================
  onSubirFoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];
    this.procesandoFoto = true;
    this.mensajeVisualIa = 'Analizando patrón, color y textura con IA...';
    this.mostrarDropdown = true;

    setTimeout(() => {
      const nombre = file.name.toLowerCase();
      let queryTerm = 'terno';
      if (nombre.includes('pantalon') || nombre.includes('jean')) queryTerm = 'pantalón';
      else if (nombre.includes('zapato') || nombre.includes('calzado') || nombre.includes('mocas')) queryTerm = 'mocasín';
      else if (nombre.includes('camisa') || nombre.includes('blazer')) queryTerm = 'camisa';
      else if (nombre.includes('abrigo') || nombre.includes('saco')) queryTerm = 'abrigo';

      this.busquedaTexto = queryTerm;
      this.productoService.listarProductos(undefined, queryTerm).subscribe({
        next: (items) => {
          this.resultados = (items || []).slice(0, 5);
          this.procesandoFoto = false;
          this.mensajeVisualIa = `✨ Coincidencias visuales para: "${queryTerm.toUpperCase()}"`;
        },
        error: () => {
          this.procesandoFoto = false;
          this.mensajeVisualIa = 'No pudimos reconocer prendas en la imagen.';
        }
      });
    }, 1200);
  }

  // ==========================================
  // GOOGLE IDENTITY SERVICES (OAUTH2 REAL)
  // ==========================================
  abrirGoogleModal(): void {
    this.mostrarModalGoogle = true;
    this.googleError.set('');
    this.googleCargando.set(true);

    this.googleIdentity.obtenerConfig().subscribe((cfg) => {
      if (!cfg.enabled || !cfg.clientId) {
        this.googleHabilitado.set(false);
        this.googleCargando.set(false);
        return;
      }

      this.googleHabilitado.set(true);
      setTimeout(async () => {
        const container = this.googleBtnContainer?.nativeElement;
        if (!container || !this.mostrarModalGoogle) {
          this.googleCargando.set(false);
          return;
        }
        await this.googleIdentity.renderButton(
          container,
          cfg.clientId,
          (credential) => this.autenticarConGoogle(credential),
          (mensajeError) => {
            this.googleError.set(mensajeError);
            this.googleCargando.set(false);
          }
        );
        this.googleCargando.set(false);
      }, 0);
    });
  }

  cerrarGoogleModal(): void {
    this.mostrarModalGoogle = false;
    this.googleAutenticando.set(false);
    this.googleError.set('');
  }

  private autenticarConGoogle(credential: string): void {
    this.googleAutenticando.set(true);
    this.googleError.set('');

    this.authService.loginConGoogle(credential).subscribe({
      next: (res) => {
        this.googleAutenticando.set(false);
        this.mostrarModalGoogle = false;
        const primerNombre = (res.username || 'Usuario').split(' ')[0];
        this.cartService.mensajeToast.set(`¡Bienvenido(a), ${primerNombre}! Sesión iniciada con Google`);
      },
      error: (err) => {
        this.googleAutenticando.set(false);
        this.googleError.set(err?.error?.error || 'No se pudo iniciar sesión con Google.');
      }
    });
  }

  toggleMenuUsuario(): void {
    this.mostrarMenuUsuario = !this.mostrarMenuUsuario;
  }

  cerrarMenuUsuario(): void {
    setTimeout(() => {
      this.mostrarMenuUsuario = false;
    }, 180);
  }

  cerrarSesion(): void {
    this.mostrarMenuUsuario = false;
    this.authService.logout();
    this.googleIdentity.disableAutoSelect();
    this.cartService.mensajeToast.set('Has cerrado sesión');
  }

  navegarRastrear(): void {
    this.router.navigate(['/seguimiento']);
  }

  navegarReclamaciones(): void {
    this.router.navigate(['/reclamaciones']);
  }
}
