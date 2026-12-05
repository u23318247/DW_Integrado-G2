import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../../../services/auth.service';
import { AdminLayoutComponent } from './admin-layout';
import { permisoGuard } from '../admin.guards';

function sesion(roles: string[] | null): void {
  // Los guards exigen además un token guardado y vigente (AuthService.getToken()).
  if (roles) localStorage.setItem('jwt_token', 'token-de-prueba');
  else localStorage.removeItem('jwt_token');
  TestBed.inject(AuthService).currentUser.set(
    roles ? { nombre: 'Ana Pérez', email: 'ana@lmll.pe', roles: [...roles, 'ROLE_USER'] } : null,
  );
}

describe('Panel: menú y guards por rol', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
  });

  function secciones(roles: string[]): string[] {
    sesion(roles);
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return Array.from(el.querySelectorAll('[data-seccion]')).map((a) => a.getAttribute('data-seccion') ?? '');
  }

  it('el repartidor solo ve Inicio y Pedidos', () => {
    expect(secciones(['ROLE_REPARTIDOR'])).toEqual(['dashboard', 'pedidos']);
  });

  it('el administrador ve todas las secciones y su rol en la cabecera', () => {
    expect(secciones(['ROLE_ADMIN'])).toEqual(['dashboard', 'pedidos', 'productos', 'inventario', 'reclamaciones', 'ingresos']);
    const fixture = TestBed.createComponent(AdminLayoutComponent);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).toContain('Ana Pérez');
    expect(texto).toContain('Administrador');
    expect(texto).toContain('Volver a la tienda');
  });

  function guard(permiso: Parameters<typeof permisoGuard>[0]): boolean | string {
    const resultado = TestBed.runInInjectionContext(() =>
      permisoGuard(permiso)({} as ActivatedRouteSnapshot, { url: '/admin/x' } as RouterStateSnapshot),
    );
    return resultado instanceof UrlTree ? TestBed.inject(Router).serializeUrl(resultado) : (resultado as boolean);
  }

  it('permisoGuard: personal sin permiso → inicio del panel; cliente → tienda; sin sesión → login', () => {
    sesion(['ROLE_REPARTIDOR']);
    expect(guard('pedidos.ver')).toBe(true);
    expect(guard('productos.ver')).toBe('/admin/dashboard');
    sesion(['ROLE_ADMIN']);
    expect(guard('ingresos.ver')).toBe(true);
    sesion(['ROLE_CLIENTE']);
    expect(guard('pedidos.ver')).toBe('/');
    sesion(null);
    expect(guard('pedidos.ver')).toBe('/auth/login?volver=%2Fadmin%2Fx');
  });
});
