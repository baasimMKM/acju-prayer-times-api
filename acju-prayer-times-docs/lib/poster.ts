import type { PrayerKey, PrayerTimesMap } from '@/lib/prayer-times';

export const POSTER_SIZE = 1080;
export const POSTER_LOCATION_SLUG = 'colombo-gampaha-kalutara';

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

/** Positions on the 1080×1080 artwork, measured from the original design. */
const TIME_SLOTS: ReadonlyArray<{ key: PrayerKey; x: number; color: string; shade: string; depth: number; arch: readonly [number, number] }> = [
  { key: 'fajr', x: 110, color: '#ffe9f1', shade: '12,6,40', depth: 0.25, arch: [27, 192] },
  { key: 'dhuhr', x: 325, color: '#ffffff', shade: '0,28,84', depth: 0.62, arch: [234, 410] },
  { key: 'asr', x: 540, color: '#ffffff', shade: '84,36,0', depth: 0.66, arch: [450, 628] },
  { key: 'maghrib', x: 755, color: '#ffe8df', shade: '70,8,0', depth: 0.5, arch: [667, 842] },
  { key: 'isha', x: 970, color: '#dce3ff', shade: '0,6,36', depth: 0.2, arch: [884, 1049] },
];
const HOUR_BASELINE = 492;
const MINUTE_BASELINE = 617;
const DIGIT_SIZE = 122;
const DIGIT_MAX_WIDTH = 152;
const DIGIT_FONT = 'PosterDigits';

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/** Small deterministic generator, so everyone sees the same look on a given date. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sequence: the next theme each day. Random: shuffled in rounds, so every theme
 * appears once per round and no colour repeats two days running.
 */
export function themeForDate(date: string, mode: ThemeMode): PosterTheme {
  const day = dayNumber(date);
  const n = POSTER_THEMES.length;
  const index = day % n;
  if (mode === 'sequence') return POSTER_THEMES[index];

  const shuffled = (round: number) => {
    const order = POSTER_THEMES.map((_, i) => i);
    const rand = seededRandom(round * 7919);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  };
  const round = Math.floor(day / n);
  const order = shuffled(round);
  // Swap the first two on a clash, but never touch the round's last entry.
  if (order[0] === shuffled(round - 1)[n - 1]) [order[0], order[1]] = [order[1], order[0]];
  return POSTER_THEMES[order[index]];
}

export function patternForDate(date: string): PosterPattern {
  const real = POSTER_PATTERNS.slice(1);
  return real[dayNumber(date) % real.length];
}

/** "15:27" becomes ["03", "27"], matching the design. Returns null for bad data. */
export function toPosterTime(time: string | undefined): [string, string] | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(time ?? '');
  if (!match) return null;
  const hour = Number(match[1]);
  if (hour > 23 || Number(match[2]) > 59) return null;
  return [String(hour % 12 || 12).padStart(2, '0'), match[2]];
}

export function posterFileName(date: string, theme: PosterTheme): string {
  return `prayer-times-colombo-${date}-${theme.id}.png`;
}

export interface PosterAssets {
  background: HTMLImageElement;
  lettering: HTMLImageElement;
  mask: HTMLImageElement;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

export async function loadPosterAssets(): Promise<PosterAssets> {
  const font = new FontFace(DIGIT_FONT, 'url(/poster/digits.woff2)', { weight: '600' });
  const [background, lettering, mask] = await Promise.all([
    loadImage('/poster/background.png'),
    loadImage('/poster/lettering.png'),
    loadImage('/poster/frame-mask.png'),
    font.load(),
  ]);
  document.fonts.add(font);
  return { background, lettering, mask };
}

function newLayer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');
  return [canvas, ctx];
}

/** Red channel of the mask: 255 where the artwork may be recoloured. */
function readMask(mask: HTMLImageElement): Uint8ClampedArray {
  const [, ctx] = newLayer();
  ctx.drawImage(mask, 0, 0, POSTER_SIZE, POSTER_SIZE);
  return ctx.getImageData(0, 0, POSTER_SIZE, POSTER_SIZE).data;
}

function hueToRgb(hue: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + hue / 60) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Recolours the stonework, keeping its light and shade. The five skies stay as designed. */
function recolour(ctx: CanvasRenderingContext2D, mask: Uint8ClampedArray, theme: PosterTheme) {
  if (theme.hue === null) return;
  const image = ctx.getImageData(0, 0, POSTER_SIZE, POSTER_SIZE);
  const px = image.data;
  const [hr, hg, hb] = hueToRgb(theme.hue);
  const hueLuma = luma(hr, hg, hb);
  for (let i = 0; i < px.length; i += 4) {
    const m = mask[i] / 255;
    if (m === 0) continue;
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const y = luma(r, g, b);
    const max = Math.max(r, g, b);
    let chroma = (max - Math.min(r, g, b)) * theme.saturation;
    // Stay inside 0..255 without shifting the hue.
    const up = 1 - hueLuma;
    if (chroma * up > 255 - y) chroma = (255 - y) / up;
    if (chroma * hueLuma > y) chroma = y / hueLuma;
    px[i] = r + (y + chroma * (hr - hueLuma) - r) * m;
    px[i + 1] = g + (y + chroma * (hg - hueLuma) - g) * m;
    px[i + 2] = b + (y + chroma * (hb - hueLuma) - b) * m;
  }
  ctx.putImageData(image, 0, 0);
}

function starPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, points: number, inner: number) {
  for (let i = 0; i <= points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const rad = i % 2 ? r * inner : r;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
}

function tracePattern(ctx: CanvasRenderingContext2D, id: PosterPattern['id'], cell: number) {
  const end = POSTER_SIZE + cell * 2;
  let row = 0;
  if (id === 'khatam') {
    for (let y = -cell; y < end; y += cell)
      for (let x = -cell; x < end; x += cell) {
        starPath(ctx, x, y, cell / 2, 8, 0.765);
        starPath(ctx, x + cell / 2, y + cell / 2, cell * 0.2, 4, 0.45);
      }
  } else if (id === 'hexstar') {
    const step = cell * 0.866;
    for (let y = -cell; y < end; y += step, row++)
      for (let x = -cell + (row % 2 ? cell / 2 : 0); x < end; x += cell) starPath(ctx, x, y, cell / 2, 6, 0.577);
  } else if (id === 'lattice') {
    for (let y = -cell; y < end; y += cell)
      for (let x = -cell; x < end; x += cell) {
        starPath(ctx, x, y, cell / 2, 4, 0.5);
        starPath(ctx, x + cell / 2, y + cell / 2, cell / 2, 4, 0.5);
        starPath(ctx, x, y, cell * 0.22, 4, 0.707);
      }
  } else {
    for (let y = -cell; y < end; y += cell / 2, row++)
      for (let x = -cell + (row % 2 ? cell / 2 : 0); x < end; x += cell)
        for (const r of [0.5, 0.36]) {
          ctx.moveTo(x - cell * r, y);
          ctx.quadraticCurveTo(x - cell * r, y - cell * r * 0.8, x, y - cell * r * 1.2);
          ctx.quadraticCurveTo(x + cell * r, y - cell * r * 0.8, x + cell * r, y);
        }
  }
}

/** Fine geometric line work on the wall above the arches and on the floor. */
function drawPattern(
  ctx: CanvasRenderingContext2D,
  mask: Uint8ClampedArray,
  pattern: PosterPattern,
  theme: PosterTheme,
  date: string,
) {
  if (pattern.id === 'none') return;
  const rand = seededRandom(dayNumber(date) * 31);
  const [layer, lctx] = newLayer();
  lctx.strokeStyle = theme.hue === null ? '#ffc26b' : theme.swatch;
  lctx.lineWidth = 1.5;
  lctx.beginPath();
  tracePattern(lctx, pattern.id, 54 + Math.round(rand() * 4) * 9);
  lctx.stroke();

  const image = lctx.getImageData(0, 0, POSTER_SIZE, POSTER_SIZE);
  const px = image.data;
  for (let y = 0; y < POSTER_SIZE; y++) {
    // Strong at the top, fading out before the columns; back again on the floor.
    const wall = Math.min(1, Math.max(0, (300 - y) / 90));
    const floor = Math.min(1, Math.max(0, (y - 815) / 60));
    const strength = wall * 0.42 + floor * 0.3;
    for (let x = 0; x < POSTER_SIZE; x++) {
      const i = (y * POSTER_SIZE + x) * 4;
      px[i + 3] *= strength * (mask[i] / 255);
    }
  }
  lctx.putImageData(image, 0, 0);
  ctx.drawImage(layer, 0, 0);
}

/** Darkens the sky behind one column of digits, inside its arch, fading out above and below. */
function drawShade(ctx: CanvasRenderingContext2D, [left, right]: readonly [number, number], shade: string, depth: number) {
  const top = 365;
  const bottom = 680;
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, `rgba(${shade},0)`);
  gradient.addColorStop(0.25, `rgba(${shade},${depth})`);
  gradient.addColorStop(0.75, `rgba(${shade},${depth})`);
  gradient.addColorStop(1, `rgba(${shade},0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(left, top, right - left, bottom - top);
}

export interface PosterOptions {
  date: string;
  times: PrayerTimesMap;
  theme: PosterTheme;
  pattern: PosterPattern;
}

export function renderPoster(canvas: HTMLCanvasElement, assets: PosterAssets, options: PosterOptions) {
  // Check every time first, so a poster can never go out with one missing.
  const slots = TIME_SLOTS.map((slot) => {
    const time = toPosterTime(options.times[slot.key]);
    if (!time) throw new Error(`The ${slot.key} time is missing for this date.`);
    return { ...slot, time };
  });

  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');

  const mask = readMask(assets.mask);
  ctx.drawImage(assets.background, 0, 0, POSTER_SIZE, POSTER_SIZE);
  recolour(ctx, mask, options.theme);
  drawPattern(ctx, mask, options.pattern, options.theme, options.date);
  ctx.drawImage(assets.lettering, 0, 0, POSTER_SIZE, POSTER_SIZE);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${DIGIT_SIZE}px ${DIGIT_FONT}`;
  for (const slot of slots) {
    drawShade(ctx, slot.arch, slot.shade, slot.depth);
    ctx.fillStyle = slot.color;
    // A wide soft shadow, then a tight one, keeps the digits clear of bright clouds.
    for (const [blur, alpha] of [
      [22, 0.75],
      [5, 0.85],
    ]) {
      ctx.shadowColor = `rgba(${slot.shade},${alpha})`;
      ctx.shadowBlur = blur;
      ctx.shadowOffsetY = 2;
      ctx.fillText(slot.time[0], slot.x, HOUR_BASELINE, DIGIT_MAX_WIDTH);
      ctx.fillText(slot.time[1], slot.x, MINUTE_BASELINE, DIGIT_MAX_WIDTH);
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }
}
