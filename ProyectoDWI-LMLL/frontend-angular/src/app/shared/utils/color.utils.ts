import { slugify } from './slug.utils';

/** Colores del catálogo (nombres en español tal como vienen del backend) → hex. */
const COLOR_HEX: Record<string, string> = {
  negro: '#151515',
  'negro-azabache': '#0e0e10',
  blanco: '#fafafa',
  'blanco-marfil': '#f6f1e7',
  'blanco-perla': '#f4edea',
  marfil: '#f6f1e7',
  crema: '#efe6d2',
  champagne: '#f2e3c6',
  beige: '#d8c3a5',
  'beige-camel': '#c19a6b',
  camel: '#c19a6b',
  arena: '#dccbb0',
  nude: '#e6d2c0',
  gris: '#8d8d8d',
  'gris-jaspe': '#a9a9a6',
  'gris-denim': '#6b7684',
  'gris-carbon': '#3d3f43',
  'gris-oxford': '#4a4e5a',
  grafito: '#3a3b3e',
  azul: '#2b5cc8',
  'azul-marino': '#1c2541',
  'azul-indigo': '#2f3c7e',
  'azul-clasico': '#3b5f9a',
  celeste: '#8ec5e8',
  verde: '#2e8b57',
  'verde-oliva': '#6b7140',
  'verde-salvia': '#9caf88',
  'verde-militar': '#4b5320',
  'verde-esmeralda': '#2d6a4f',
  'verde-botella': '#1b4332',
  rojo: '#c62828',
  vino: '#6d1a2b',
  'vino-tinto': '#58111a',
  burdeos: '#4a0e17',
  fucsia: '#d1267c',
  rosa: '#f0a6c0',
  'rosa-palo': '#e8c4c4',
  lila: '#b9a2d8',
  morado: '#7b3fa0',
  amarillo: '#f2c94c',
  naranja: '#ef7d32',
  marron: '#6f4e37',
  cafe: '#6f4e37',
  'cafe-conac': '#7b4a2a',
  conac: '#8b5a2b',
  dorado: '#c9a14a',
  oro: '#c9a14a',
  'oro-rosa': '#b76e79',
  plateado: '#c0c0c4',
  plata: '#c0c0c4',
};

const HEX_POR_DEFECTO = '#9a948c';

/** Devuelve el hex aproximado de un color por su nombre ("Azul Índigo" → "#2f3c7e"). */
export function obtenerHexColor(nombreColor: string): string {
  const slug = slugify(nombreColor);
  if (COLOR_HEX[slug]) return COLOR_HEX[slug];
  // "Azul Petróleo" → intenta con la primera palabra ("azul").
  const primera = slug.split('-')[0];
  return COLOR_HEX[primera] ?? HEX_POR_DEFECTO;
}

/** true si el color es tan claro que necesita borde para verse sobre fondo blanco. */
export function esColorClaro(nombreColor: string): boolean {
  const hex = obtenerHexColor(nombreColor).replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const luminancia = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminancia > 0.78;
}
