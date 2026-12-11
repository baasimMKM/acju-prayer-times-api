import { POSTER_PATTERNS, POSTER_THEMES, type PosterTheme, type ThemeMode } from '@/lib/poster-themes';
import { DEFAULT_CAPTION_CONFIG, readCaption, type CaptionConfig } from '@/lib/poster-caption';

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

const BUILT_IN: Record<string, string> = {
  'builtin:background': '/poster/background.png',
  'builtin:arches': '/poster/arches.png',
  'builtin:sky': '/poster/sky.png',
  'builtin:titles': '/poster/lettering.png',
};

export const BLENDS = ['source-over', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light', 'darken', 'lighten', 'color-dodge', 'color-burn', 'lighter'] as const;
export type Blend = (typeof BLENDS)[number];

interface BaseLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;
  /** Takes the colour of the day. */
  daily: boolean;
}

/** A picture. x and y are its top left corner on the 1080×1080 poster. */
export interface ImageLayer extends BaseLayer {
  type: 'image';
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
  blend: Blend;
  /** Extra colour for pale or grey pictures, which would otherwise show little of the day's colour. */
  tint: number;
}

/** Writing. x is its centre, y is the baseline of its first line. */
export interface TypeLayer extends BaseLayer {
  type: 'text' | 'time' | 'date';
  text: string;
  prayer: SlotKey;
  format: 'stacked' | 'line';
  ampm: boolean;
  gap: number;
  x: number;
  y: number;
  size: number;
  color: string;
  font: string;
  shadow: number;
  shadowColor: string;
}

/** The Islamic pattern of the day. */
export interface PatternLayer extends BaseLayer {
  type: 'pattern';
  /** Draw only inside this picture layer. */
  clip: string | null;
  /** Only along the top and bottom, as in the original design. */
  bands: boolean;
}

export type Layer = ImageLayer | TypeLayer | PatternLayer;

export interface ThemeConfig extends PosterTheme {
  enabled: boolean;
}

export interface PosterConfig {
  version: 2;
  /** Bottom layer first. */
  layers: Layer[];
  mode: ThemeMode;
  /** Set once an admin picks the mode; until then it is random. */
  modeChosen?: true;
  themes: ThemeConfig[];
  /** Patterns that take turns. */
  patterns: string[];
  /** Year to uploaded timetable file name. */
  times: Record<string, string>;
  /** The text staff copy with the poster. */
  caption: CaptionConfig;
}

const base = (id: string, name: string, over: Partial<BaseLayer> = {}): BaseLayer => ({
  id,
  name,
  visible: true,
  locked: false,
  opacity: 1,
  daily: false,
  ...over,
});

export function imageLayer(id: string, name: string, file: string, over: Partial<ImageLayer> = {}): ImageLayer {
  return { ...base(id, name), type: 'image', file, x: 0, y: 0, w: 1080, h: 1080, blend: 'source-over', tint: 0, ...over };
}

export function typeLayer(type: TypeLayer['type'], id: string, name: string, over: Partial<TypeLayer> = {}): TypeLayer {
  return {
    ...base(id, name),
    type,
    text: '',
    prayer: 'fajr',
    format: 'stacked',
    ampm: false,
    gap: 125,
    x: 540,
    y: 540,
    size: 60,
    color: '#ffffff',
    font: 'bodoni',
    shadow: 0.45,
    shadowColor: '#0c0628',
    ...over,
  };
}

export const patternLayer = (id: string, over: Partial<PatternLayer> = {}): PatternLayer => ({
  ...base(id, 'Islamic pattern', { daily: true }),
  type: 'pattern',
  clip: null,
  bands: false,
  ...over,
});

const time = (prayer: SlotKey, x: number, color: string, shadowColor: string, over: Partial<TypeLayer> = {}) =>
  typeLayer('time', `time-${prayer}`, SLOT_LABELS[prayer], { prayer, x, y: 492, size: 122, color, shadowColor, ...over });

const DEFAULT_LAYERS: Layer[] = [
  imageLayer('background', 'Background', 'builtin:background', { locked: true }),
  imageLayer('arches', 'Stone arches', 'builtin:arches', { locked: true, daily: true }),
  patternLayer('pattern', { clip: 'arches', bands: true, locked: true }),
  imageLayer('titles', 'Titles', 'builtin:titles', { locked: true }),
  imageLayer('sky', 'Sky shading', 'builtin:sky', { locked: true }),
  time('fajr', 110, '#ffe9f1', '#0c0628'),
  time('sunrise', 540, '#ffffff', '#140e28', { visible: false, y: 760, size: 60, format: 'line' }),
  time('dhuhr', 325, '#ffffff', '#001c54'),
  time('asr', 540, '#ffffff', '#542400'),
  time('maghrib', 755, '#ffe8df', '#460800'),
  time('isha', 970, '#dce3ff', '#000624'),
  typeLayer('date', 'date', 'Date', { visible: false, y: 1068, size: 22, color: '#ffefd9', shadow: 0 }),
];

export const DEFAULT_CONFIG: PosterConfig = {
  version: 2,
  layers: DEFAULT_LAYERS,
  mode: 'random',
  themes: POSTER_THEMES.map((t) => ({ ...t, enabled: true })),
  patterns: POSTER_PATTERNS.slice(1).map((p) => p.id),
  times: {},
  caption: DEFAULT_CAPTION_CONFIG,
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
const font = (v: unknown) => (isFontName(v) || POSTER_FONTS.some((f) => f.id === v) ? (v as string) : 'bodoni');

function readLayer(input: unknown): Layer | null {
  const l = obj(input);
  if (typeof l.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(l.id)) return null;
  const common = base(l.id, (typeof l.name === 'string' && l.name.trim().slice(0, 60)) || 'Layer', {
    visible: l.visible !== false,
    locked: l.locked === true,
    opacity: num(l.opacity, 0, 1, 1),
    daily: l.daily === true,
  });
  if (l.type === 'image') {
    const file = typeof l.file === 'string' && (l.file in BUILT_IN || isImageName(l.file)) ? l.file : null;
    if (!file) return null;
    return {
      ...common,
      type: 'image',
      file,
      x: num(l.x, -4000, 4000, 0),
      y: num(l.y, -4000, 4000, 0),
      w: num(l.w, 4, 6000, 1080),
      h: num(l.h, 4, 6000, 1080),
      blend: (BLENDS as readonly unknown[]).includes(l.blend) ? (l.blend as Blend) : 'source-over',
      tint: num(l.tint, 0, 1, 0),
    };
  }
  if (l.type === 'pattern') {
    return {
      ...common,
      type: 'pattern',
      clip: typeof l.clip === 'string' && /^[a-z0-9-]{1,40}$/.test(l.clip) ? l.clip : null,
      bands: l.bands === true,
    };
  }
  if (l.type === 'text' || l.type === 'time' || l.type === 'date') {
    const prayer = (SLOT_KEYS as readonly unknown[]).includes(l.prayer) ? (l.prayer as SlotKey) : 'fajr';
    return {
      ...common,
      type: l.type,
      text: typeof l.text === 'string' ? l.text.slice(0, 120) : '',
      prayer,
      format: l.format === 'line' ? 'line' : 'stacked',
      ampm: l.ampm === true,
      gap: num(l.gap, 0, 600, 125),
      x: num(l.x, -500, 1580, 540),
      y: num(l.y, -500, 1580, 540),
      size: num(l.size, 8, 500, 60),
      color: colour(l.color, '#ffffff'),
      font: font(l.font),
      shadow: num(l.shadow, 0, 1, 0.45),
      shadowColor: colour(l.shadowColor, '#0c0628'),
    };
  }
  return null;
}

/** Layers for settings saved before the layer editor existed. */
function fromVersion1(c: Record<string, unknown>): Layer[] {
  const slots = obj(c.slots);
  const line = obj(c.dateLine);
  const size = num(c.digitSize, 20, 220, 122);
  const shadow = num(c.shadow, 0, 1, 0.45);
  const custom = isImageName(c.artwork);
  const layers: Layer[] = [];
  for (const l of DEFAULT_LAYERS) {
    if (l.type === 'time') {
      const s = obj(slots[l.prayer]);
      const y = num(s.hourY, 0, 1080, l.y);
      layers.push({
        ...l,
        visible: l.prayer !== 'sunrise' || s.show === true,
        x: num(s.x, 0, 1080, l.x),
        y,
        gap: Math.max(0, num(s.minuteY, 0, 1080, y + l.gap) - y),
        size,
        color: colour(s.color, l.color),
        font: font(c.font),
        format: c.format === 'line' ? 'line' : 'stacked',
        ampm: c.ampm === true,
        shadow,
      });
    } else if (l.type === 'date') {
      layers.push({
        ...l,
        visible: line.show === true,
        x: num(line.x, 0, 1080, 540),
        y: num(line.y, 0, 1080, 1068),
        size: num(line.size, 12, 80, 22),
        color: colour(line.color, '#ffefd9'),
        font: font(c.font),
      });
    } else if (!custom) {
      layers.push({ ...l });
    } else if (l.id === 'background') {
      layers.push({ ...l, type: 'image', file: c.artwork as string, daily: c.colourArea === 'all' } as ImageLayer);
      if (isImageName(c.lettering)) layers.push(imageLayer('titles', 'Titles', c.lettering, { locked: true }));
    }
  }
  const names = obj(c.names);
  if (names.show === true) {
    const gap = num(names.gap, 0, 300, 20);
    for (const l of layers.filter((x): x is TypeLayer => x.type === 'time' && x.visible)) {
      layers.push(
        typeLayer('text', `name-${l.prayer}`, `${SLOT_LABELS[l.prayer]} name`, {
          text: SLOT_LABELS[l.prayer],
          x: l.x,
          y: Math.round(l.y - size * 0.75 - gap),
          size: num(names.size, 12, 120, 32),
          color: colour(names.color, '#ffffff'),
          font: l.font,
        }),
      );
    }
  }
  (Array.isArray(c.texts) ? c.texts : [])
    .slice(0, 8)
    .map(obj)
    .forEach((t, i) => {
      const text = typeof t.text === 'string' ? t.text.slice(0, 120) : '';
      layers.push(
        typeLayer('text', `text-${i}`, text.slice(0, 30) || 'Text', {
          text,
          x: num(t.x, 0, 1080, 540),
          y: num(t.y, 0, 1080, 540),
          size: num(t.size, 12, 200, 40),
          color: colour(t.color, '#ffffff'),
          font: font(c.font),
          shadow: 0,
        }),
      );
    });
  return layers;
}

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

  let layers: Layer[];
  if (Array.isArray(c.layers)) {
    layers = c.layers
      .slice(0, 60)
      .map(readLayer)
      .filter((l): l is Layer => l !== null)
      .filter((l, i, all) => all.findIndex((o) => o.id === l.id) === i);
    // Every prayer always has a layer, so one can be hidden but never lost.
    for (const l of DEFAULT_LAYERS)
      if (l.type === 'time' && !layers.some((o) => o.type === 'time' && o.prayer === l.prayer)) layers.push({ ...l });
  } else {
    layers = 'slots' in c ? fromVersion1(c) : DEFAULT_LAYERS.map((l) => ({ ...l }));
  }

  return {
    version: 2,
    layers,
    mode: c.modeChosen === true && c.mode === 'sequence' ? 'sequence' : 'random',
    ...(c.modeChosen === true ? { modeChosen: true as const } : {}),
    themes: safeThemes,
    patterns: Array.isArray(c.patterns)
      ? POSTER_PATTERNS.slice(1)
          .map((p) => p.id as string)
          .filter((id) => (c.patterns as unknown[]).includes(id))
      : d.patterns,
    times: Object.fromEntries(
      Object.entries(obj(c.times)).filter(([y, f]) => /^20\d\d$/.test(y) && isFileName(f) && f.endsWith('.json')),
    ) as Record<string, string>,
    caption: readCaption(c.caption),
  };
}

const uploaded = (name: string) => `/api/poster/file/${name}`;
export const imageUrl = (file: string) => BUILT_IN[file] ?? uploaded(file);
export const fontUrl = (id: string) => POSTER_FONTS.find((f) => f.id === id)?.file ?? uploaded(id);
export const timesUrl = (config: PosterConfig, year: string) =>
  config.times[year] ? uploaded(config.times[year]) : `/poster/times/${year}.json`;
