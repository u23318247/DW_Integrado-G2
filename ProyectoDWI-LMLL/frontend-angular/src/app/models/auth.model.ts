/** Cuerpo de `POST /api/auth/login`. */
export interface LoginRequest {
  /** Correo del usuario (no distingue mayúsculas). */
  username: string;
  password: string;
}

/** Cuerpo de `POST /api/auth/registro`. */
export interface RegistroRequest {
  nombre: string;
  email: string;
  password: string;
  /** Vacío u 8 dígitos. */
  dni?: string;
  /** Vacío o 9 dígitos empezando con 9. */
  telefono?: string;
  direccion?: string;
}

/** Rol principal que devuelve el backend. */
export type Rol = 'ROLE_ADMIN' | 'ROLE_VENDEDOR' | 'ROLE_ALMACENERO' | 'ROLE_REPARTIDOR' | 'ROLE_CLIENTE';

/** Roles que pueden entrar al panel de administración. */
export const ROLES_PANEL: readonly string[] = ['ROLE_ADMIN', 'ROLE_VENDEDOR', 'ROLE_ALMACENERO', 'ROLE_REPARTIDOR'];

/** Respuesta de login, registro y login con Google (`AuthResponse` en docs/API.md). */
export interface AuthResponse {
  token: string;
  tipo: string;
  id: number;
  /** Identificador de login (el correo). */
  username: string;
  /** Nombre visible. */
  nombre: string;
  email: string;
  rol: Rol | string;
  /** Todas las autoridades (incluye ROLE_USER). */
  roles: string[];
  /** Foto de perfil (solo con Google). */
  avatar?: string | null;
  /** Vigencia del token en milisegundos (30 min por defecto). */
  expiraEnMs: number;
}

/** Usuario de la sesión guardado en el navegador. */
export interface UsuarioInfo {
  id?: number;
  nombre: string;
  email: string;
  rol?: string;
  roles: string[];
  avatar?: string | null;
  /** Momento (epoch ms) en que vence el token. */
  expiraEn?: number;
}

/** Perfil de `GET /api/auth/me` (para prellenar el checkout). */
export interface PerfilUsuario {
  usuario: {
    id: number;
    nombre: string;
    email: string;
    dni?: string | null;
    telefono?: string | null;
    direccion?: string | null;
    fechaRegistro?: string | null;
  };
  rol: string;
  roles: string[];
}

export interface GoogleAuthConfig {
  enabled: boolean;
  clientId: string;
}

/** Formato común de error de la API (docs/API.md → Errores). */
export interface ApiError {
  timestamp?: string;
  status: number;
  error?: string;
  /** Mensaje en español, listo para mostrar. */
  message?: string;
  path?: string;
  /** Solo en 400 de validación: campo → mensaje. */
  errores?: Record<string, string>;
}
