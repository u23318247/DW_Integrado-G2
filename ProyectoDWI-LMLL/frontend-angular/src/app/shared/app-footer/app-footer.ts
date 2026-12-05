import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { MonedaService } from '../../services/moneda.service';
import { ThemeService } from '../../services/theme.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, FormsModule],
  templateUrl: './app-footer.html',
  styleUrl: './app-footer.scss',
})
export class AppFooter {
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  protected readonly moneda = inject(MonedaService);
  private readonly toast = inject(ToastService);

  protected readonly anio = new Date().getFullYear();
  protected readonly correo = signal('');
  protected readonly errorCorreo = signal('');

  protected readonly redes = [
    { nombre: 'Instagram', icono: 'instagram', url: 'https://www.instagram.com/' },
    { nombre: 'TikTok', icono: 'tiktok', url: 'https://www.tiktok.com/' },
    { nombre: 'Facebook', icono: 'facebook', url: 'https://www.facebook.com/' },
    { nombre: 'WhatsApp', icono: 'whatsapp', url: 'https://wa.me/51999999999' },
  ];

  protected suscribirse(evento: Event): void {
    evento.preventDefault();
    const correo = this.correo().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) {
      this.errorCorreo.set('Ingresa un correo válido, por ejemplo nombre@correo.com');
      return;
    }
    this.errorCorreo.set('');
    this.correo.set('');
    this.toast.exito('¡Listo! Te avisaremos de los nuevos drops del Club LMLL.');
  }

  protected cerrarSesion(): void {
    this.auth.logout();
    this.toast.info('Cerraste sesión. ¡Vuelve pronto!');
  }
}
