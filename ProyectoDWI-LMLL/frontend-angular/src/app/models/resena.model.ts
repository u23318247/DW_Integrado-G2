/** Reseña de producto (`/api/resenas`). */
export interface Resena {
  id: number;
  productoId: number;
  autor: string;
  calificacion: number;
  comentario: string;
  fechaCreacion: string;
}

/** Respuesta de `GET /api/resenas/producto/{id}`. */
export interface ResumenResenas {
  productoId: number;
  total: number;
  promedio: number;
  resenas: Resena[];
}

/** Cuerpo de `POST /api/resenas`. */
export interface NuevaResena {
  productoId: number;
  autor: string;
  calificacion: number;
  comentario: string;
}
