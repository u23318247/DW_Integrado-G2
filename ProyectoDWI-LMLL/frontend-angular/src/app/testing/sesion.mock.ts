import { AuthResponse } from '../models/auth.model';

/** Respuesta de login/registro de prueba (docs/API.md → AuthResponse). */
export function authResponse(cambios: Partial<AuthResponse> = {}): AuthResponse {
  return {
    token: 'token-de-prueba',
    tipo: 'Bearer',
    id: 7,
    username: 'ana@correo.com',
    nombre: 'Ana María Pérez',
    email: 'ana@correo.com',
    rol: 'ROLE_CLIENTE',
    roles: ['ROLE_CLIENTE', 'ROLE_USER'],
    avatar: null,
    expiraEnMs: 1_800_000,
    ...cambios,
  };
}

/** Deja una sesión guardada en localStorage como lo hace AuthService. */
export function guardarSesionEnStorage(roles: string[] = ['ROLE_CLIENTE', 'ROLE_USER'], expiraEn = Date.now() + 600_000): void {
  localStorage.setItem('jwt_token', 'token-guardado');
  localStorage.setItem(
    'auth_user',
    JSON.stringify({ id: 3, nombre: 'Ana Pérez', email: 'ana@correo.com', rol: roles[0], roles, expiraEn }),
  );
}
