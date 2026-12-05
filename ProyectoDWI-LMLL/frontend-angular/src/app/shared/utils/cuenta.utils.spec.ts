import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import {
  PATRON_CELULAR,
  claseEstadoPedido,
  coincidenContrasenas,
  destinoTrasLogin,
  erroresDeCampo,
  formatearSoles,
  formatearTarjeta,
  formatearVencimiento,
  luhnValido,
  marcaTarjeta,
  mensajeError,
  normalizarCodigoSeguimiento,
  patronOpcional,
  rutaSegura,
  separarNombre,
  vencimientoValido,
} from './cuenta.utils';

describe('cuenta.utils', () => {
  describe('rutaSegura / destinoTrasLogin', () => {
    it('acepta solo rutas internas que no sean de /auth', () => {
      expect(rutaSegura('/mis-pedidos')).toBe('/mis-pedidos');
      expect(rutaSegura('/productos?categoria=polos')).toBe('/productos?categoria=polos');
      expect(rutaSegura('https://otro.com')).toBeNull();
      expect(rutaSegura('//otro.com/x')).toBeNull();
      expect(rutaSegura('/auth/login')).toBeNull();
      expect(rutaSegura('/auth/logout?x=1')).toBeNull();
      expect(rutaSegura('/autos')).toBe('/autos');
      expect(rutaSegura('')).toBeNull();
      expect(rutaSegura(null)).toBeNull();
    });

    it('prioriza ?volver=, luego el panel para el personal y si no el inicio', () => {
      expect(destinoTrasLogin('/pago', true)).toBe('/pago');
      expect(destinoTrasLogin(null, true)).toBe('/admin/dashboard');
      expect(destinoTrasLogin(null, false)).toBe('/');
      expect(destinoTrasLogin('/auth/registro', false)).toBe('/');
    });
  });

  describe('mensajeError / erroresDeCampo', () => {
    it('usa el message en español de la API', () => {
      const err = new HttpErrorResponse({ status: 401, error: { status: 401, message: 'Correo o contraseña incorrectos.' } });
      expect(mensajeError(err)).toBe('Correo o contraseña incorrectos.');
    });

    it('explica la falta de conexión y el límite de intentos', () => {
      expect(mensajeError(new HttpErrorResponse({ status: 0 }))).toContain('No pudimos conectar');
      expect(mensajeError(new HttpErrorResponse({ status: 429 }))).toContain('demasiados intentos');
      expect(mensajeError(new HttpErrorResponse({ status: 403, error: 'Invalid CORS request' }), 'X')).toBe('X');
    });

    it('lee los errores por campo de un 400', () => {
      const err = new HttpErrorResponse({ status: 400, error: { status: 400, errores: { email: 'El correo es obligatorio.' } } });
      expect(erroresDeCampo(err)).toEqual({ email: 'El correo es obligatorio.' });
      expect(erroresDeCampo(new HttpErrorResponse({ status: 500 }))).toEqual({});
    });
  });

  describe('validadores de formularios', () => {
    it('coincidenContrasenas marca el grupo cuando la confirmación es distinta', () => {
      const grupo = new FormGroup(
        { password: new FormControl('secreta1'), confirmar: new FormControl('secreta2') },
        { validators: coincidenContrasenas() },
      );
      expect(grupo.hasError('noCoinciden')).toBe(true);
      grupo.controls.confirmar.setValue('secreta1');
      expect(grupo.valid).toBe(true);
    });

    it('patronOpcional deja pasar vacío pero valida si hay valor', () => {
      const c = new FormControl('', patronOpcional(PATRON_CELULAR));
      expect(c.valid).toBe(true);
      c.setValue('812345678');
      expect(c.hasError('pattern')).toBe(true);
      c.setValue('912345678');
      expect(c.valid).toBe(true);
    });
  });

  describe('tarjetas', () => {
    it('valida con Luhn las tarjetas de prueba', () => {
      expect(luhnValido('4111 1111 1111 1111')).toBe(true);
      expect(luhnValido('5555555555554444')).toBe(true);
      expect(luhnValido('4000000000000002')).toBe(true);
      expect(luhnValido('4111111111111112')).toBe(false);
      expect(luhnValido('1234')).toBe(false);
    });

    it('vencimiento MM/AA: formato, vigente y vencida', () => {
      const hoy = new Date(2026, 11, 4); // 4 dic 2026
      expect(vencimientoValido('12/26', hoy)).toBe('ok');
      expect(vencimientoValido('11/26', hoy)).toBe('vencida');
      expect(vencimientoValido('13/27', hoy)).toBe('formato');
      expect(vencimientoValido('1227', hoy)).toBe('formato');
    });

    it('formatea número, vencimiento y detecta la marca', () => {
      expect(formatearTarjeta('4111111111111111')).toBe('4111 1111 1111 1111');
      expect(formatearVencimiento('1229')).toBe('12/29');
      expect(formatearVencimiento('1')).toBe('1');
      expect(marcaTarjeta('4111')).toBe('VISA');
      expect(marcaTarjeta('5555 5555')).toBe('MASTERCARD');
      expect(marcaTarjeta('6011')).toBeNull();
    });
  });

  describe('pedidos', () => {
    it('normaliza el código de seguimiento', () => {
      expect(normalizarCodigoSeguimiento(' lmll-7k3f9q2m ')).toBe('LMLL-7K3F9Q2M');
      expect(normalizarCodigoSeguimiento('7K3F9Q2M')).toBe('LMLL-7K3F9Q2M');
      expect(normalizarCodigoSeguimiento('LMLL7K3F9Q2M')).toBe('LMLL-7K3F9Q2M');
      expect(normalizarCodigoSeguimiento(null)).toBe('');
    });

    it('separa nombres y apellidos', () => {
      expect(separarNombre('Ana Pérez')).toEqual({ nombres: 'Ana', apellidos: 'Pérez' });
      expect(separarNombre('Ana María Pérez Díaz')).toEqual({ nombres: 'Ana María', apellidos: 'Pérez Díaz' });
      expect(separarNombre('Ana')).toEqual({ nombres: 'Ana', apellidos: '' });
    });

    it('elige el badge por estado y formatea soles', () => {
      expect(claseEstadoPedido('PAGADO')).toBe('lm-badge lm-badge--success');
      expect(claseEstadoPedido('CANCELADO')).toBe('lm-badge lm-badge--danger');
      expect(formatearSoles(173.8)).toBe('S/ 173.80');
      expect(formatearSoles(null)).toBe('S/ 0.00');
      expect(formatearSoles(-1.98)).toBe('−S/ 1.98');
    });
  });
});
