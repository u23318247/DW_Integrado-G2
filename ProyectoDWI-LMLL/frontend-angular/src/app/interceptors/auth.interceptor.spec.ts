import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor, reiniciarInterceptorAuth } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { guardarSesionEnStorage } from '../testing/sesion.mock';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  function configurar() {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
  }

  beforeEach(() => {
    localStorage.clear();
    reiniciarInterceptorAuth();
  });
  afterEach(() => backend.verify());

  it('agrega el token a las llamadas a la API', () => {
    guardarSesionEnStorage();
    configurar();
    http.get('/api/mis-pedidos').subscribe();
    const req = backend.expectOne('/api/mis-pedidos');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-guardado');
    req.flush([]);
  });

  it('sin sesión no agrega la cabecera', () => {
    configurar();
    http.get('/api/productos').subscribe();
    const req = backend.expectOne('/api/productos');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush([]);
  });

  it('un 401 con token cierra la sesión y lleva al login con ?volver=', () => {
    guardarSesionEnStorage();
    configurar();
    vi.spyOn(router, 'url', 'get').mockReturnValue('/mis-pedidos');
    let error: unknown;
    http.get('/api/mis-pedidos').subscribe({ error: (e) => (error = e) });
    backend.expectOne('/api/mis-pedidos').flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    const auth = TestBed.inject(AuthService);
    expect(error).toBeTruthy();
    expect(auth.isLoggedIn()).toBe(false);
    expect(auth.sesionExpirada()).toBe(true);
    expect(localStorage.getItem('jwt_token')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/auth/login'], { queryParams: { volver: '/mis-pedidos' } });
  });

  it('un 401 del login (credenciales incorrectas) no redirige', () => {
    configurar();
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/auth/login').flush({ status: 401 }, { status: 401, statusText: 'Unauthorized' });
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
