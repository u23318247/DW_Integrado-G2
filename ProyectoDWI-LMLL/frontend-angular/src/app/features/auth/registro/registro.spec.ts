import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { RegistroComponent, crearFormularioRegistro } from './registro';
import { authResponse } from '../../../testing/sesion.mock';

describe('Registro', () => {
  describe('validación del formulario', () => {
    const formulario = () => crearFormularioRegistro(TestBed.inject(NonNullableFormBuilder));
    const validos = { nombre: 'Ana Pérez', email: 'ana@correo.com', telefono: '', dni: '', password: 'secreta', confirmar: 'secreta' };

    it('es válido con lo mínimo que pide la API (DNI y celular opcionales)', () => {
      const f = formulario();
      f.setValue(validos);
      expect(f.valid).toBe(true);
    });

    it('exige nombre, correo válido y contraseña de 6 a 72 caracteres', () => {
      const f = formulario();
      f.setValue({ ...validos, nombre: '', email: 'ana@', password: '123', confirmar: '123' });
      expect(f.controls.nombre.hasError('required')).toBe(true);
      expect(f.controls.email.hasError('email')).toBe(true);
      expect(f.controls.password.hasError('minlength')).toBe(true);
      f.controls.password.setValue('x'.repeat(73));
      expect(f.controls.password.hasError('maxlength')).toBe(true);
    });

    it('las contraseñas deben coincidir', () => {
      const f = formulario();
      f.setValue({ ...validos, confirmar: 'otra-cosa' });
      expect(f.hasError('noCoinciden')).toBe(true);
      expect(f.valid).toBe(false);
    });

    it('DNI de 8 dígitos y celular de 9 que empiece con 9 (si se escriben)', () => {
      const f = formulario();
      f.setValue({ ...validos, dni: '1234567', telefono: '812345678' });
      expect(f.controls.dni.hasError('pattern')).toBe(true);
      expect(f.controls.telefono.hasError('pattern')).toBe(true);
      f.patchValue({ dni: '12345678', telefono: '912345678' });
      expect(f.valid).toBe(true);
    });
  });

  describe('RegistroComponent', () => {
    let http: HttpTestingController;
    let router: Router;

    function crear(query: Record<string, string> = {}) {
      TestBed.configureTestingModule({
        imports: [RegistroComponent],
        providers: [
          provideRouter([]),
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
        ],
      });
      http = TestBed.inject(HttpTestingController);
      router = TestBed.inject(Router);
      vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const fixture = TestBed.createComponent(RegistroComponent);
      fixture.detectChanges();
      return { fixture, c: fixture.componentInstance as any };
    }

    beforeEach(() => localStorage.clear());
    afterEach(() => http.verify());

    it('crea la cuenta, inicia sesión y vuelve a ?volver=', () => {
      const { c } = crear({ volver: '/pago' });
      c.form.setValue({ nombre: ' Ana Pérez ', email: 'ANA@Correo.com', telefono: '912345678', dni: '', password: 'secreta', confirmar: 'secreta' });
      c.crearCuenta();
      const req = http.expectOne('/api/auth/registro');
      expect(req.request.body).toEqual({ nombre: 'Ana Pérez', email: 'ana@correo.com', password: 'secreta', telefono: '912345678', dni: undefined });
      req.flush(authResponse(), { status: 201, statusText: 'Created' });
      expect(localStorage.getItem('jwt_token')).toBe('token-de-prueba');
      expect(router.navigateByUrl).toHaveBeenCalledWith('/pago', { replaceUrl: true });
    });

    it('muestra el 409 (correo ya registrado) con enlace para ingresar', () => {
      const { fixture, c } = crear();
      c.form.setValue({ nombre: 'Ana', email: 'ana@correo.com', telefono: '', dni: '', password: 'secreta', confirmar: 'secreta' });
      c.crearCuenta();
      http
        .expectOne('/api/auth/registro')
        .flush({ status: 409, message: 'El correo ana@correo.com ya está registrado. Inicia sesión.' }, { status: 409, statusText: 'Conflict' });
      fixture.detectChanges();
      const alerta: HTMLElement = fixture.nativeElement.querySelector('[data-testid=registro-error]');
      expect(alerta.textContent).toContain('ya está registrado');
      expect(alerta.querySelector('a')?.textContent).toContain('Ingresar con ese correo');
    });

    it('pinta los errores por campo de un 400 del backend', () => {
      const { fixture, c } = crear();
      c.form.setValue({ nombre: 'Ana', email: 'ana@correo.com', telefono: '', dni: '', password: 'secreta', confirmar: 'secreta' });
      c.crearCuenta();
      http.expectOne('/api/auth/registro').flush(
        { status: 400, message: 'Revisa los datos enviados.', errores: { email: 'El formato del correo no es válido.' } },
        { status: 400, statusText: 'Bad Request' },
      );
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#reg-email-error').textContent).toContain('El formato del correo no es válido.');
    });
  });
});
