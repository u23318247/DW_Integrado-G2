import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, convertToParamMap, provideRouter } from '@angular/router';
import { authGuard, invitadoGuard, rolGuard } from './auth.guards';
import { guardarSesionEnStorage } from '../testing/sesion.mock';

/** Ejecuta un guard funcional dentro del inyector de pruebas. */
function ejecutar(guard: Function, url = '/mis-pedidos', query: Record<string, string> = {}) {
  const ruta = { queryParamMap: convertToParamMap(query) } as ActivatedRouteSnapshot;
  const estado = { url } as RouterStateSnapshot;
  return TestBed.runInInjectionContext(() => guard(ruta, estado));
}

function texto(resultado: unknown): string {
  return resultado instanceof UrlTree ? TestBed.inject(Router).serializeUrl(resultado) : String(resultado);
}

describe('Guards de sesión', () => {
  beforeEach(() => localStorage.clear());

  function configurar() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  }

  describe('authGuard', () => {
    it('sin sesión lleva al login recordando la página en ?volver=', () => {
      configurar();
      expect(texto(ejecutar(authGuard, '/mis-pedidos'))).toBe('/auth/login?volver=%2Fmis-pedidos');
    });

    it('con sesión vigente deja pasar', () => {
      guardarSesionEnStorage();
      configurar();
      expect(ejecutar(authGuard)).toBe(true);
    });

    it('con el token vencido cierra la sesión y lleva al login', () => {
      guardarSesionEnStorage(['ROLE_CLIENTE'], Date.now() - 1000);
      configurar();
      expect(texto(ejecutar(authGuard, '/pago'))).toBe('/auth/login?volver=%2Fpago');
      expect(localStorage.getItem('jwt_token')).toBeNull();
    });
  });

  describe('rolGuard', () => {
    it('sin sesión lleva al login', () => {
      configurar();
      expect(texto(ejecutar(rolGuard('ROLE_ADMIN'), '/admin/pedidos'))).toBe('/auth/login?volver=%2Fadmin%2Fpedidos');
    });

    it('un cliente no entra al panel: vuelve al inicio', () => {
      guardarSesionEnStorage(['ROLE_CLIENTE', 'ROLE_USER']);
      configurar();
      expect(texto(ejecutar(rolGuard('ROLE_ADMIN', 'ROLE_VENDEDOR'), '/admin/dashboard'))).toBe('/');
    });

    it('un vendedor entra a una ruta que admite su rol', () => {
      guardarSesionEnStorage(['ROLE_VENDEDOR', 'ROLE_USER']);
      configurar();
      expect(ejecutar(rolGuard('ROLE_ADMIN', 'ROLE_VENDEDOR'), '/admin/dashboard')).toBe(true);
    });
  });

  describe('invitadoGuard (login y registro)', () => {
    it('sin sesión muestra la página', () => {
      configurar();
      expect(ejecutar(invitadoGuard, '/auth/login')).toBe(true);
    });

    it('con sesión de cliente va a ?volver= o al inicio', () => {
      guardarSesionEnStorage();
      configurar();
      expect(texto(ejecutar(invitadoGuard, '/auth/login', { volver: '/pago' }))).toBe('/pago');
      expect(texto(ejecutar(invitadoGuard, '/auth/login'))).toBe('/');
    });

    it('con sesión del personal va al panel', () => {
      guardarSesionEnStorage(['ROLE_ALMACENERO', 'ROLE_USER']);
      configurar();
      expect(texto(ejecutar(invitadoGuard, '/auth/login'))).toBe('/admin/dashboard');
    });

    it('ignora un ?volver= externo', () => {
      guardarSesionEnStorage();
      configurar();
      expect(texto(ejecutar(invitadoGuard, '/auth/login', { volver: '//sitio-malicioso.com' }))).toBe('/');
    });
  });
});
