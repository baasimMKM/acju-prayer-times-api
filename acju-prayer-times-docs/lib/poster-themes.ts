export type ThemeMode = 'sequence' | 'random';

export interface PosterTheme {
  id: string;
  name: string;
  /** Hue for the stonework, or null to keep the original artwork colours. */
  hue: number | null;
  saturation: number;
  swatch: string;
}

export const POSTER_THEMES: readonly PosterTheme[] = [
  { id: 'gold', name: 'Original gold', hue: null, saturation: 1, swatch: '#d99a3d' },
  { id: 'emerald', name: 'Emerald', hue: 155, saturation: 0.85, swatch: '#2fa577' },
  { id: 'sapphire', name: 'Sapphire', hue: 216, saturation: 0.95, swatch: '#3f7fdc' },
  { id: 'ruby', name: 'Ruby', hue: 352, saturation: 0.9, swatch: '#d04560' },
  { id: 'teal', name: 'Teal', hue: 184, saturation: 0.85, swatch: '#2fa3ad' },
  { id: 'amethyst', name: 'Amethyst', hue: 274, saturation: 0.8, swatch: '#9460d8' },
  { id: 'rose', name: 'Rose', hue: 326, saturation: 0.65, swatch: '#cf6ba6' },
  { id: 'silver', name: 'Silver', hue: 215, saturation: 0.12, swatch: '#a9b2bf' },
];

export interface PosterPattern {
  id: 'none' | 'khatam' | 'hexstar' | 'lattice' | 'scales';
  name: string;
}

export const POSTER_PATTERNS: readonly PosterPattern[] = [
  { id: 'none', name: 'None' },
  { id: 'khatam', name: 'Eight-point star' },
  { id: 'hexstar', name: 'Six-point star' },
  { id: 'lattice', name: 'Lattice' },
  { id: 'scales', name: 'Arches' },
];
