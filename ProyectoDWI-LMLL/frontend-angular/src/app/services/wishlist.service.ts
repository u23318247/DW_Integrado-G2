import { Injectable, inject, signal, computed } from '@angular/core';
import { ConfigService } from './config.service';

/**
 * Favoritos del visitante (IDs de producto en localStorage `llama_wishlist_ids`).
 * El catálogo los muestra con `/productos?favoritos=1`.
 */
@Injectable({ providedIn: 'root' })
export class WishlistService {
  private readonly config = inject(ConfigService);

  private readonly _ids = signal<number[]>(this.leerIds());

  readonly ids = this._ids.asReadonly();
  readonly idsSet = computed(() => new Set(this._ids()));
  readonly total = computed(() => this._ids().length);
  /** Alias de `total` (compatibilidad). */
  readonly totalFavoritos = this.total;

  /** Agrega o quita un producto. Devuelve true si quedó en favoritos. */
  toggle(productoId: number): boolean {
    const actual = this._ids();
    const estaba = actual.includes(productoId);
    const siguiente = estaba ? actual.filter((id) => id !== productoId) : [...actual, productoId];
    this._ids.set(siguiente);
    this.guardarIds(siguiente);
    return !estaba;
  }

  tiene(productoId: number): boolean {
    return this.idsSet().has(productoId);
  }

  esFavorito(productoId: number | undefined): boolean {
    return productoId !== undefined && this.tiene(productoId);
  }

  limpiar(): void {
    this._ids.set([]);
    this.guardarIds([]);
  }

  private leerIds(): number[] {
    try {
      const raw = localStorage.getItem(this.config.storageKeys.wishlist);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === 'number') : [];
    } catch {
      return [];
    }
  }

  private guardarIds(ids: number[]): void {
    try {
      localStorage.setItem(this.config.storageKeys.wishlist, JSON.stringify(ids));
    } catch {
      // Sin acción si localStorage no está disponible
    }
  }
}
