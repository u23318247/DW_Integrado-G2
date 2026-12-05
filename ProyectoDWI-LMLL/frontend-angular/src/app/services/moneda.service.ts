import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ConfigService } from './config.service';

export type MonedaCodigo = 'PEN' | 'USD';

interface TipoCambioResponse {
  tasa: number;
  fuente?: string;
  actualizadoEn?: string;
}

/**
 * Moneda de visualización (PEN por defecto, USD opcional) y tipo de cambio.
 * Los precios del backend siempre están en PEN; este servicio solo convierte
 * para mostrar. Usar el componente <app-price> en vez de formatear a mano.
 * La tasa se pide una sola vez a `GET /api/tipo-cambio` (con respaldo 3.75).
 */
@Injectable({ providedIn: 'root' })
export class MonedaService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ConfigService);
  private tasaSolicitada = false;

  private readonly _moneda = signal<MonedaCodigo>(this.leerMonedaInicial());
  private readonly _tasaUsd = signal<number>(this.config.defaultExchangeRate);

  readonly moneda = this._moneda.asReadonly();
  /** Soles por 1 USD. */
  readonly tasaUsd = this._tasaUsd.asReadonly();
  readonly simbolo = computed(() => (this._moneda() === 'USD' ? 'US$' : 'S/'));

  setMoneda(moneda: MonedaCodigo): void {
    this._moneda.set(moneda);
    if (moneda === 'USD') this.cargarTasa();
    try {
      localStorage.setItem(this.config.storageKeys.currency, moneda);
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  alternar(): void {
    this.setMoneda(this._moneda() === 'PEN' ? 'USD' : 'PEN');
  }

  setTasaUsd(tasa: number): void {
    if (tasa > 0) this._tasaUsd.set(tasa);
  }

  /** Pide la tasa al backend (solo la primera vez). */
  cargarTasa(): void {
    if (this.tasaSolicitada) return;
    this.tasaSolicitada = true;
    this.http.get<TipoCambioResponse>(this.config.apiUrl('/tipo-cambio')).subscribe({
      next: (res) => this.setTasaUsd(Number(res?.tasa)),
      error: () => (this.tasaSolicitada = false),
    });
  }

  /** Convierte un monto en PEN a la moneda activa (2 decimales). */
  convertir(montoPen: number, moneda: MonedaCodigo = this._moneda()): number {
    const valor = moneda === 'USD' ? montoPen / this._tasaUsd() : montoPen;
    return Math.round(valor * 100) / 100;
  }

  /** "S/ 1,234.50" o "US$ 329.20" según la moneda activa (o la indicada). */
  formatear(montoPen: number, moneda: MonedaCodigo = this._moneda()): string {
    const valor = this.convertir(Number(montoPen) || 0, moneda);
    const texto = valor.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${moneda === 'USD' ? 'US$' : 'S/'} ${texto}`;
  }

  private leerMonedaInicial(): MonedaCodigo {
    try {
      const guardada = localStorage.getItem(this.config.storageKeys.currency);
      if (guardada === 'USD') {
        queueMicrotask(() => this.cargarTasa());
        return 'USD';
      }
    } catch {
      // sin localStorage
    }
    return this.config.defaultCurrency;
  }
}
