import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import {
  AuthResponse,
  GoogleAuthConfig,
  LoginRequest,
  PerfilUsuario,
  ROLES_PANEL,
  RegistroRequest,
  UsuarioInfo,
} from '../models/auth.model';

/**
 * Sesión JWT de la tienda (docs/API.md → Autenticación).
 * Guarda el token y el usuario en localStorage, expone el usuario como signal y
 * cierra la sesión sola cuando el token vence (`expiraEnMs`).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly esNavegador = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly TOKEN_KEY = 'jwt_token';
  private readonly USER_KEY = 'auth_user';
  private temporizadorExpiracion?: ReturnType<typeof setTimeout>;

  readonly currentUser = signal<UsuarioInfo | null>(this.cargarUsuarioDeStorage());
  /** true cuando la última sesión terminó porque venció el token (para avisar en el login). */
  readonly sesionExpirada = signal(false);

  readonly isLoggedIn = computed(() => !!this.currentUser());
  readonly isAdmin = computed(() => this.tieneRol('ROLE_ADMIN'));
  readonly isVendedor = computed(() => this.tieneRol('ROLE_VENDEDOR'));
  readonly isAlmacenero = computed(() => this.tieneRol('ROLE_ALMACENERO'));
  readonly isRepartidor = computed(() => this.tieneRol('ROLE_REPARTIDOR'));
  readonly hasPanelAccess = computed(() => ROLES_PANEL.some((r) => this.tieneRol(r)));
  readonly primerNombre = computed(() => (this.currentUser()?.nombre ?? '').trim().split(/\s+/)[0] ?? '');

  constructor() {
    this.programarExpiracion(this.currentUser()?.expiraEn);
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizadorExpiracion));
  }

  login(credenciales: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/login', credenciales).pipe(tap((res) => this.guardarSesion(res)));
  }

  registro(datos: RegistroRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/registro', datos).pipe(tap((res) => this.guardarSesion(res)));
  }

  obtenerConfigGoogle(): Observable<GoogleAuthConfig> {
    return this.http.get<GoogleAuthConfig>('/api/auth/google/config');
  }

  loginConGoogle(credential: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/google', { credential }).pipe(tap((res) => this.guardarSesion(res)));
  }

  /** Perfil completo (DNI, celular, dirección) para prellenar el checkout. */
  obtenerPerfil(): Observable<PerfilUsuario> {
    return this.http.get<PerfilUsuario>('/api/auth/me');
  }

  /** Cierra la sesión: borra el token y avisa al backend (la API es stateless). */
  logout(): void {
    const habiaToken = !!this.leerToken();
    this.cerrarSesionLocal();
    if (this.esNavegador && habiaToken) {
      this.http.post('/api/auth/logout', {}).subscribe({ error: () => undefined });
    }
  }

  /** Borra la sesión del navegador sin llamar a la API (token vencido o rechazado). */
  cerrarSesionLocal(vencida = false): void {
    clearTimeout(this.temporizadorExpiracion);
    this.borrar(this.TOKEN_KEY);
    this.borrar(this.USER_KEY);
    this.currentUser.set(null);
    this.sesionExpirada.set(vencida);
  }

  /** Token vigente o null (si ya venció se cierra la sesión local). */
  getToken(): string | null {
    const token = this.leerToken();
    if (!token) return null;
    const expira = this.currentUser()?.expiraEn;
    if (expira && Date.now() >= expira) {
      this.cerrarSesionLocal(true);
      return null;
    }
    return token;
  }

  tieneRol(rol: string): boolean {
    return this.currentUser()?.roles?.includes(rol) ?? false;
  }

  private guardarSesion(res: AuthResponse): void {
    const roles = res.roles?.length ? res.roles : res.rol ? [res.rol] : [];
    const usuario: UsuarioInfo = {
      id: res.id,
      nombre: res.nombre?.trim() || res.email || res.username,
      email: res.email || res.username,
      rol: res.rol,
      roles,
      avatar: res.avatar ?? null,
      expiraEn: res.expiraEnMs > 0 ? Date.now() + res.expiraEnMs : undefined,
    };
    this.escribir(this.TOKEN_KEY, res.token);
    this.escribir(this.USER_KEY, JSON.stringify(usuario));
    this.sesionExpirada.set(false);
    this.currentUser.set(usuario);
    this.programarExpiracion(usuario.expiraEn);
  }

  /** Cierra la sesión local justo cuando vence el token. */
  private programarExpiracion(expiraEn?: number): void {
    clearTimeout(this.temporizadorExpiracion);
    if (!this.esNavegador || !expiraEn) return;
    const restante = expiraEn - Date.now();
    // setTimeout admite como máximo ~24 días.
    if (restante > 0 && restante < 2_000_000_000) {
      this.temporizadorExpiracion = setTimeout(() => this.cerrarSesionLocal(true), restante);
    }
  }

  private cargarUsuarioDeStorage(): UsuarioInfo | null {
    try {
      const token = this.leerToken();
      const data = this.esNavegador ? localStorage.getItem(this.USER_KEY) : null;
      if (!token || !data) return null;
      const usuario = JSON.parse(data) as UsuarioInfo;
      if (!usuario || !Array.isArray(usuario.roles)) return null;
      if (usuario.expiraEn && Date.now() >= usuario.expiraEn) {
        // Sesión vencida mientras la pestaña estaba cerrada.
        this.borrar(this.TOKEN_KEY);
        this.borrar(this.USER_KEY);
        return null;
      }
      return usuario;
    } catch {
      return null;
    }
  }

  private leerToken(): string | null {
    if (!this.esNavegador) return null;
    try {
      return localStorage.getItem(this.TOKEN_KEY);
    } catch {
      return null;
    }
  }

  private escribir(clave: string, valor: string): void {
    if (!this.esNavegador) return;
    try {
      localStorage.setItem(clave, valor);
    } catch {
      // Almacenamiento bloqueado: la sesión vive solo en memoria.
    }
  }

  private borrar(clave: string): void {
    if (!this.esNavegador) return;
    try {
      localStorage.removeItem(clave);
    } catch {
      // Sin acceso a localStorage.
    }
  }
}
