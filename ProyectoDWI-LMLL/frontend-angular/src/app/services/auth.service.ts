import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { AuthResponse, GoogleAuthConfig, LoginRequest, RegistroRequest, UsuarioInfo } from '../models/auth.model';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private platformId = inject(PLATFORM_ID);
  private readonly TOKEN_KEY = 'jwt_token';
  private readonly USER_KEY = 'auth_user';

  currentUser = signal<UsuarioInfo | null>(this.cargarUsuarioDeStorage());

  isLoggedIn = computed(() => !!this.currentUser());
  isAdmin = computed(() => this.currentUser()?.roles.includes('ROLE_ADMIN') ?? false);
  isVendedor = computed(() => this.currentUser()?.roles.includes('ROLE_VENDEDOR') ?? false);
  isAlmacenero = computed(() => this.currentUser()?.roles.includes('ROLE_ALMACENERO') ?? false);
  isRepartidor = computed(() => this.currentUser()?.roles.includes('ROLE_REPARTIDOR') ?? false);
  hasPanelAccess = computed(() => this.isAdmin() || this.isVendedor() || this.isAlmacenero() || this.isRepartidor());

  login(credenciales: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/login', credenciales).pipe(
      tap(res => this.guardarSesion(res))
    );
  }

  registro(datos: RegistroRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/registro', datos).pipe(
      tap(res => this.guardarSesion(res))
    );
  }

  obtenerConfigGoogle(): Observable<GoogleAuthConfig> {
    return this.http.get<GoogleAuthConfig>('/api/auth/google/config');
  }

  loginConGoogle(credential: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/google', { credential }).pipe(
      tap(res => this.guardarSesion(res))
    );
  }

  obtenerPerfil(): Observable<any> {
    return this.http.get<any>('/api/auth/me');
  }

  logout(): void {
    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.removeItem(this.TOKEN_KEY);
        localStorage.removeItem(this.USER_KEY);
      } catch (e) {
        console.warn(e);
      }
      this.http.post('/api/auth/logout', {}).subscribe({ error: () => {} });
    }
    this.currentUser.set(null);
  }

  getToken(): string | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      return localStorage.getItem(this.TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private guardarSesion(res: AuthResponse): void {
    const user: UsuarioInfo = {
      nombre: res.username,
      email: res.email,
      roles: res.roles || [],
      avatar: res.avatar
    };

    if (isPlatformBrowser(this.platformId)) {
      try {
        localStorage.setItem(this.TOKEN_KEY, res.token);
        localStorage.setItem(this.USER_KEY, JSON.stringify(user));
      } catch (e) {
        console.warn('Error guardando sesión:', e);
      }
    }
    this.currentUser.set(user);
  }

  private cargarUsuarioDeStorage(): UsuarioInfo | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const data = localStorage.getItem(this.USER_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch {
      return null;
    }
    return null;
  }
}
