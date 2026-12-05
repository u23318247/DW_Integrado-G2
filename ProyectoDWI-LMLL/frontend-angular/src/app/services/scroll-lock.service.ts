import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/**
 * Bloquea el scroll del <body> mientras haya algún panel abierto
 * (bolsa, menú móvil, filtros, modal). Cada panel usa su propio id.
 */
@Injectable({ providedIn: 'root' })
export class ScrollLockService {
  private readonly document = inject(DOCUMENT);
  private readonly duenos = new Set<string>();

  bloquear(id: string): void {
    this.duenos.add(id);
    this.actualizar();
  }

  liberar(id: string): void {
    this.duenos.delete(id);
    this.actualizar();
  }

  private actualizar(): void {
    this.document.body.classList.toggle('lm-scroll-lock', this.duenos.size > 0);
  }
}
