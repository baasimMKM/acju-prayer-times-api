import { POSTER_PATTERNS, POSTER_THEMES, type PosterTheme, type ThemeMode } from '@/lib/poster-themes';

/** Everything an admin can change. Safe to import from both server and browser code. */

export const SLOT_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type SlotKey = (typeof SLOT_KEYS)[number];

export const SLOT_LABELS: Record<SlotKey, string> = {
  fajr: 'Fajr',
  sunrise: 'Sunrise',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export const POSTER_FONTS = [
  { id: 'bodoni', name: 'Bodoni Moda', file: '/poster/digits.woff2' },
  { id: 'playfair', name: 'Playfair Display', file: '/poster/fonts/playfair-display.woff2' },
  { id: 'prata', name: 'Prata', file: '/poster/fonts/prata.woff2' },
  { id: 'cormorant', name: 'Cormorant', file: '/poster/fonts/cormorant.woff2' },
  { id: 'gloock', name: 'Gloock', file: '/poster/fonts/gloock.woff2' },
] as const;

export interface TextConfig {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
}

export interface SlotConfig {
  /** Only sunrise can be hidden; the five prayers always print. */
  show: boolean;
  x: number;
  hourY: number;
  minuteY: number;
  color: string;
}

export interface ThemeConfig extends PosterTheme {
  enabled: boolean;
}

export interface PosterConfig {
  /** Uploaded file name, or null for the built-in design. */
  artwork: string | null;
  /** Uploaded file name, null for the built-in titles, or 'none' when the artwork already includes them. */
  lettering: string | null;
  /** Where the colour themes apply. 'frame' follows the arches of the built-in design. */
  colourArea: 'frame' | 'all' | 'none';
  mode: ThemeMode;
  themes: ThemeConfig[];
  patterns: string[];
  patternStrength: number;
  slots: Record<SlotKey, SlotConfig>;
  /** Hour above minutes, or both on one line at the hour's position. */
  format: 'stacked' | 'line';
  /** Adds am or pm to one-line times. */
  ampm: boolean;
  /** A built-in font id or an uploaded font file name. */
  font: string;
  names: { show: boolean; size: number; gap: number; color: string };
  texts: TextConfig[];
  digitSize: number;
  shadow: number;
  skyShade: number;
  dateLine: { show: boolean; x: number; y: number; size: number; color: string };
  /** Year to uploaded timetable file name. */
  times: Record<string, string>;
}

const slot = (x: number, color: string): SlotConfig => ({ show: true, x, hourY: 492, minuteY: 617, color });

export const DEFAULT_CONFIG: PosterConfig = {
  artwork: null,
  lettering: null,
  colourArea: 'frame',
  mode: 'sequence',
  themes: POSTER_THEMES.map((t) => ({ ...t, enabled: true })),
  patterns: POSTER_PATTERNS.slice(1).map((p) => p.id),
  patternStrength: 1,
  slots: {
    fajr: slot(110, '#ffe9f1'),
    sunrise: { show: false, x: 540, hourY: 760, minuteY: 885, color: '#ffffff' },
    dhuhr: slot(325, '#ffffff'),
    asr: slot(540, '#ffffff'),
    maghrib: slot(755, '#ffe8df'),
    isha: slot(970, '#dce3ff'),
  },
  format: 'stacked',
  ampm: false,
  font: 'bodoni',
  names: { show: false, size: 32, gap: 20, color: '#ffffff' },
  texts: [],
  digitSize: 122,
  shadow: 0.45,
  skyShade: 1,
  dateLine: { show: false, x: 540, y: 1068, size: 22, color: '#ffefd9' },
  times: {},
};

const FILE_NAME = /^[a-z0-9]{16,40}\.(png|jpg|webp|json|woff2|woff|ttf|otf)$/;
export const isFileName = (v: unknown): v is string => typeof v === 'string' && FILE_NAME.test(v);
const isImageName = (v: unknown): v is string => isFileName(v) && /\.(png|jpg|webp)$/.test(v);
const isFontName = (v: unknown): v is string => isFileName(v) && /\.(woff2?|ttf|otf)$/.test(v);

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const colour = (v: unknown, fallback: string) =>
  typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback;
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Turns anything into a usable config: unknown fields dropped, bad values replaced, numbers kept in range. */
export function normalizeConfig(input: unknown): PosterConfig {
  const d = DEFAULT_CONFIG;
  const c = obj(input);

  const themes = (Array.isArray(c.themes) ? c.themes : [])
    .slice(0, 24)
    .map(obj)
    .filter((t) => typeof t.id === 'string' && /^[a-z0-9-]{1,30}$/.test(t.id))
    .filter((t, i, all) => all.findIndex((o) => o.id === t.id) === i)
    .map(
      (t): ThemeConfig => ({
        id: t.id as string,
        name: (typeof t.name === 'string' && t.name.trim().slice(0, 30)) || 'Colour',
        hue: t.hue === null ? null : num(t.hue, 0, 360, 0),
        saturation: num(t.saturation, 0, 1.5, 0.85),
        swatch: colour(t.swatch, '#888888'),
        enabled: t.enabled !== false,
      }),
    );
  const safeThemes = themes.length ? themes : d.themes.map((t) => ({ ...t }));
  if (!safeThemes.some((t) => t.enabled)) safeThemes[0].enabled = true;

  const slots = obj(c.slots);
  const date = obj(c.dateLine);
  const names = obj(c.names);
  return {
    artwork: isImageName(c.artwork) ? c.artwork : null,
    lettering: c.lettering === 'none' || isImageName(c.lettering) ? (c.lettering as string) : null,
    colourArea: c.colourArea === 'all' || c.colourArea === 'none' ? c.colourArea : 'frame',
    mode: c.mode === 'random' ? 'random' : 'sequence',
    themes: safeThemes,
    patterns: Array.isArray(c.patterns)
      ? POSTER_PATTERNS.slice(1)
          .map((p) => p.id as string)
          .filter((id) => (c.patterns as unknown[]).includes(id))
      : d.patterns,
    patternStrength: num(c.patternStrength, 0, 2, d.patternStrength),
    slots: Object.fromEntries(
      SLOT_KEYS.map((key) => {
        const s = obj(slots[key]);
        const f = d.slots[key];
        return [
          key,
          {
            show: key !== 'sunrise' || s.show === true,
            x: num(s.x, 0, 1080, f.x),
            hourY: num(s.hourY, 20, 1080, f.hourY),
            minuteY: num(s.minuteY, 20, 1080, f.minuteY),
            color: colour(s.color, f.color),
          },
        ];
      }),
    ) as Record<SlotKey, SlotConfig>,
    format: c.format === 'line' ? 'line' : 'stacked',
    ampm: c.ampm === true,
    font: isFontName(c.font) || POSTER_FONTS.some((f) => f.id === c.font) ? (c.font as string) : d.font,
    names: {
      show: names.show === true,
      size: num(names.size, 12, 120, d.names.size),
      gap: num(names.gap, 0, 300, d.names.gap),
      color: colour(names.color, d.names.color),
    },
    texts: (Array.isArray(c.texts) ? c.texts : []).slice(0, 8).map(obj).map((t) => ({
      text: typeof t.text === 'string' ? t.text.slice(0, 80) : '',
      x: num(t.x, 0, 1080, 540),
      y: num(t.y, 10, 1080, 540),
      size: num(t.size, 12, 200, 40),
      color: colour(t.color, '#ffffff'),
    })),
    digitSize: num(c.digitSize, 20, 220, d.digitSize),
    shadow: num(c.shadow, 0, 1, d.shadow),
    skyShade: num(c.skyShade, 0, 2, d.skyShade),
    dateLine: {
      show: date.show === true,
      x: num(date.x, 0, 1080, d.dateLine.x),
      y: num(date.y, 10, 1080, d.dateLine.y),
      size: num(date.size, 12, 80, d.dateLine.size),
      color: colour(date.color, d.dateLine.color),
    },
    times: Object.fromEntries(
      Object.entries(obj(c.times)).filter(([y, f]) => /^20\d\d$/.test(y) && isFileName(f) && f.endsWith('.json')),
    ) as Record<string, string>,
  };
}

export const fontUrl = (font: string) => POSTER_FONTS.find((f) => f.id === font)?.file ?? fileUrl(font);
export const fileUrl = (name: string) => `/api/poster/file/${name}`;
export const timesUrl = (config: PosterConfig, year: string) =>
  config.times[year] ? fileUrl(config.times[year]) : `/poster/times/${year}.json`;
