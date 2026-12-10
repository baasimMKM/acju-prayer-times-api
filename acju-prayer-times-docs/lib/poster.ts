import { fontUrl, SLOT_KEYS, SLOT_LABELS, type PosterConfig, type SlotKey } from '@/lib/poster-config';
import { POSTER_PATTERNS, POSTER_THEMES, type PosterPattern, type PosterTheme, type ThemeMode } from '@/lib/poster-themes';
import type { PrayerTimesMap } from '@/lib/prayer-times';

export const POSTER_SIZE = 1080;

/** Sky tint behind each column of digits, fitted to the arches of the built-in design. */
const SKY: Readonly<Record<SlotKey, { shade: string; depth: number; arch: readonly [number, number] }>> = {
  fajr: { shade: '12,6,40', depth: 0, arch: [27, 192] },
  sunrise: { shade: '20,14,40', depth: 0, arch: [0, 0] },
  dhuhr: { shade: '0,28,84', depth: 0.22, arch: [234, 410] },
  asr: { shade: '84,36,0', depth: 0.24, arch: [450, 628] },
  maghrib: { shade: '70,8,0', depth: 0.12, arch: [667, 842] },
  isha: { shade: '0,6,36', depth: 0, arch: [884, 1049] },
};
const DIGIT_FONT = 'PosterDigits';
const DIGIT_WIDTH_RATIO = 1.246;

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
export function themeForDate(date: string, mode: ThemeMode, themes: readonly PosterTheme[] = POSTER_THEMES): PosterTheme {
  const day = dayNumber(date);
  const n = themes.length;
  const index = day % n;
  // With one or two colours there is nothing to shuffle.
  if (mode === 'sequence' || n < 3) return themes[index];

  const shuffled = (round: number) => {
    const order = themes.map((_, i) => i);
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
  return themes[order[index]];
}

export function patternForDate(date: string, allowed: readonly string[]): PosterPattern {
  const real = POSTER_PATTERNS.slice(1).filter((p) => allowed.includes(p.id));
  return real.length ? real[dayNumber(date) % real.length] : POSTER_PATTERNS[0];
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
  lettering: HTMLImageElement | null;
  mask: HTMLImageElement;
  family: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

const fonts = new Map<string, Promise<string>>();

/** Loads a font once and returns the family name to draw with. */
function loadFont(font: string): Promise<string> {
  let ready = fonts.get(font);
  if (!ready) {
    const family = `${DIGIT_FONT}-${font.replace(/[^a-z0-9]/gi, '')}`;
    ready = new FontFace(family, `url(${fontUrl(font)})`).load().then((face) => {
      document.fonts.add(face);
      return family;
    });
    ready.catch(() => fonts.delete(font));
    fonts.set(font, ready);
  }
  return ready;
}

export async function loadPosterAssets(design: Pick<PosterConfig, 'artwork' | 'lettering' | 'font'>): Promise<PosterAssets> {
  const file = (name: string | null, builtIn: string) => (name ? `/api/poster/file/${name}` : builtIn);
  const [background, lettering, mask, family] = await Promise.all([
    loadImage(file(design.artwork, '/poster/background.png')),
    design.lettering === 'none' ? null : loadImage(file(design.lettering, '/poster/lettering.png')),
    loadImage('/poster/frame-mask.png'),
    loadFont(design.font),
  ]);
  return { background, lettering, mask, family };
}

function newLayer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');
  return [canvas, ctx];
}

/** Red channel of the mask: 255 where the artwork may be recoloured. */
function readMask(mask: HTMLImageElement, area: PosterConfig['colourArea']): Uint8ClampedArray {
  if (area !== 'frame') return new Uint8ClampedArray(POSTER_SIZE * POSTER_SIZE * 4).fill(area === 'all' ? 255 : 0);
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
  power: number,
) {
  if (pattern.id === 'none' || power === 0) return;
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
    const strength = Math.min(1, (wall * 0.42 + floor * 0.3) * power);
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
  config: PosterConfig;
}

export function renderPoster(canvas: HTMLCanvasElement, assets: PosterAssets, options: PosterOptions) {
  const { config } = options;
  // Check every time first, so a poster can never go out with one missing.
  const slots = SLOT_KEYS.filter((key) => config.slots[key].show).map((key) => {
    const time = toPosterTime(options.times[key]);
    if (!time) throw new Error(`The ${key} time is missing for this date.`);
    return { ...config.slots[key], ...SKY[key], key, time };
  });

  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');

  const mask = readMask(assets.mask, config.colourArea);
  ctx.drawImage(assets.background, 0, 0, POSTER_SIZE, POSTER_SIZE);
  if (config.colourArea !== 'none') recolour(ctx, mask, options.theme);
  // With recolouring off, patterns still show; they just are not limited to the stonework.
  const patternMask = config.colourArea === 'none' ? readMask(assets.mask, 'all') : mask;
  drawPattern(ctx, patternMask, options.pattern, options.theme, options.date, config.patternStrength);
  if (assets.lettering) ctx.drawImage(assets.lettering, 0, 0, POSTER_SIZE, POSTER_SIZE);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const maxWidth = config.digitSize * DIGIT_WIDTH_RATIO;
  for (const slot of slots) {
    const depth = Math.min(0.9, slot.depth * config.skyShade);
    if (depth > 0 && !config.artwork) drawShade(ctx, slot.arch, slot.shade, depth);
    ctx.fillStyle = slot.color;
    // One light shadow, just enough to lift the digits off bright clouds.
    ctx.shadowColor = `rgba(${slot.shade},${config.shadow})`;
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
    ctx.font = `${config.digitSize}px ${assets.family}`;
    if (config.format === 'line') {
      const pm = Number(options.times[slot.key].slice(0, 2)) >= 12;
      ctx.fillText(slot.time.join(':') + (config.ampm ? (pm ? ' pm' : ' am') : ''), slot.x, slot.hourY);
    } else {
      ctx.fillText(slot.time[0], slot.x, slot.hourY, maxWidth);
      ctx.fillText(slot.time[1], slot.x, slot.minuteY, maxWidth);
    }
    if (config.names.show) {
      ctx.font = `${config.names.size}px ${assets.family}`;
      ctx.fillStyle = config.names.color;
      ctx.fillText(SLOT_LABELS[slot.key], slot.x, slot.hourY - config.digitSize * 0.75 - config.names.gap);
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  const line = config.dateLine;
  if (line.show) {
    ctx.font = `${line.size}px ${assets.family}`;
    ctx.fillStyle = line.color;
    const label = new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${options.date}T00:00:00Z`));
    ctx.fillText(label, line.x, line.y, 1000);
  }
  for (const t of config.texts) {
    ctx.font = `${t.size}px ${assets.family}`;
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
}
