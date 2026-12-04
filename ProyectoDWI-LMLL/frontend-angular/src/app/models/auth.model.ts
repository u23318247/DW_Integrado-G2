export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegistroRequest {
  nombre: string;
  email: string;
  password: string;
  telefono?: string;
  direccion?: string;
}

export interface AuthResponse {
  token: string;
  tipo: string;
  username: string;
  email: string;
  roles: string[];
  avatar?: string;
}

export interface UsuarioInfo {
  id?: number;
  nombre: string;
  apellidos?: string;
  email: string;
  telefono?: string;
  direccion?: string;
  distrito?: string;
  provincia?: string;
  departamento?: string;
  dni?: string;
  roles: string[];
  avatar?: string;
}

export interface GoogleAuthConfig {
  enabled: boolean;
  clientId: string;
}
