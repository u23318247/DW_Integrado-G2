import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { authResponse, guardarSesionEnStorage } from '../testing/sesion.mock';

describe('AuthService', () => {
  let http: HttpTestingController;

  function crear(): AuthService {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(AuthService);
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('guarda id, nombre visible, roles y vencimiento del AuthResponse', () => {
    const auth = crear();
    auth.login({ username: 'ana@correo.com', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(authResponse());
    const u = auth.currentUser()!;
    expect(u.id).toBe(7);
    expect(u.nombre).toBe('Ana María Pérez');
    expect(auth.primerNombre()).toBe('Ana');
    expect(u.roles).toContain('ROLE_CLIENTE');
    expect(u.expiraEn).toBeGreaterThan(Date.now());
    expect(auth.hasPanelAccess()).toBe(false);
    expect(localStorage.getItem('jwt_token')).toBe('token-de-prueba');
  });

  it('detecta acceso al panel por rol', () => {
    const auth = crear();
    auth.login({ username: 'r@x.com', password: 'x' }).subscribe();
    http.expectOne('/api/auth/login').flush(authResponse({ rol: 'ROLE_REPARTIDOR', roles: ['ROLE_REPARTIDOR', 'ROLE_USER'] }));
    expect(auth.hasPanelAccess()).toBe(true);
    expect(auth.isRepartidor()).toBe(true);
  });

  it('descarta al iniciar una sesión guardada con el token vencido', () => {
    guardarSesionEnStorage(['ROLE_CLIENTE'], Date.now() - 1);
    const auth = crear();
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('jwt_token')).toBeNull();
  });

  it('logout borra la sesión y avisa al backend', () => {
    guardarSesionEnStorage();
    const auth = crear();
    expect(auth.isLoggedIn()).toBe(true);
    auth.logout();
    http.expectOne('/api/auth/logout').flush({ mensaje: 'ok' });
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('auth_user')).toBeNull();
  });
});
