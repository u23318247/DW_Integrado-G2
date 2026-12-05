import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { LoginComponent } from './login';
import { GoogleIdentityService } from '../../../services/google-identity.service';
import { AuthService } from '../../../services/auth.service';
import { authResponse } from '../../../testing/sesion.mock';

describe('LoginComponent', () => {
  let http: HttpTestingController;
  let router: Router;

  function crear(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        // Google deshabilitado: la página debe funcionar igual.
        { provide: GoogleIdentityService, useValue: { obtenerConfig: () => of({ enabled: false, clientId: '' }), disableAutoSelect: () => undefined } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as any };
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => http.verify());

  it('con el formulario vacío no llama a la API y muestra los mensajes', () => {
    const { fixture, c } = crear();
    c.ingresar();
    fixture.detectChanges();
    http.expectNone('/api/auth/login');
    const texto = fixture.nativeElement.textContent;
    expect(texto).toContain('Ingresa tu correo.');
    expect(texto).toContain('Ingresa tu contraseña.');
  });

  it('después de ingresar vuelve a la página de ?volver=', () => {
    const { c } = crear({ volver: '/mis-pedidos' });
    c.form.setValue({ email: 'ana@correo.com', password: 'secreta' });
    c.ingresar();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.body).toEqual({ username: 'ana@correo.com', password: 'secreta' });
    req.flush(authResponse());
    expect(router.navigateByUrl).toHaveBeenCalledWith('/mis-pedidos', { replaceUrl: true });
    expect(TestBed.inject(AuthService).currentUser()?.nombre).toBe('Ana María Pérez');
  });

  it('sin ?volver= el personal va al panel y el cliente al inicio', () => {
    const { c } = crear();
    c.form.setValue({ email: 'admin@email.com', password: 'admin123' });
    c.ingresar();
    http.expectOne('/api/auth/login').flush(authResponse({ rol: 'ROLE_ADMIN', roles: ['ROLE_ADMIN', 'ROLE_USER'] }));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin/dashboard', { replaceUrl: true });
  });

  it('ignora un ?volver= externo', () => {
    const { c } = crear({ volver: 'https://phishing.example' });
    c.form.setValue({ email: 'ana@correo.com', password: 'secreta' });
    c.ingresar();
    http.expectOne('/api/auth/login').flush(authResponse());
    expect(router.navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
  });

  it('con credenciales incorrectas muestra el mensaje del backend y limpia la contraseña', () => {
    const { fixture, c } = crear();
    c.form.setValue({ email: 'ana@correo.com', password: 'mala' });
    c.ingresar();
    http
      .expectOne('/api/auth/login')
      .flush({ status: 401, message: 'Correo o contraseña incorrectos.' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid=login-error]').textContent).toContain('Correo o contraseña incorrectos.');
    expect(c.form.controls.password.value).toBe('');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
