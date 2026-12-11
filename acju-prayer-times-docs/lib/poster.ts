import {
  fontUrl,
  imageUrl,
  type ImageLayer,
  type Layer,
  type PatternLayer,
  type PosterConfig,
  type TypeLayer,
} from '@/lib/poster-config';
import { POSTER_PATTERNS, POSTER_THEMES, type PosterPattern, type PosterTheme, type ThemeMode } from '@/lib/poster-themes';
import type { PrayerTimesMap } from '@/lib/prayer-times';

export const POSTER_SIZE = 1080;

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
  return themes[pickForDay(dayNumber(date), themes.length, mode, 7919)];
}

/** Which of n choices a day gets: in turn, or shuffled in rounds with no repeat two days running. */
function pickForDay(day: number, n: number, mode: ThemeMode, seed: number): number {
  const index = day % n;
  // With one or two choices there is nothing to shuffle.
  if (mode === 'sequence' || n < 3) return index;

  const shuffled = (round: number) => {
    const order = Array.from({ length: n }, (_, i) => i);
    const rand = seededRandom(round * seed);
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
  return order[index];
}

/** The day's pattern, following the same mode as the colours. */
export function patternForDate(date: string, allowed: readonly string[], mode: ThemeMode = 'sequence'): PosterPattern {
  const real = POSTER_PATTERNS.slice(1).filter((p) => allowed.includes(p.id));
  return real.length ? real[pickForDay(dayNumber(date), real.length, mode, 6151)] : POSTER_PATTERNS[0];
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
  images: ReadonlyMap<string, HTMLImageElement>;
  /** Font id to the family name to draw with. */
  fonts: ReadonlyMap<string, string>;
}

const images = new Map<string, Promise<HTMLImageElement>>();
const fonts = new Map<string, Promise<string>>();

function loadImage(file: string): Promise<HTMLImageElement> {
  let ready = images.get(file);
  if (!ready) {
    ready = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Could not load ${file}`));
      img.src = imageUrl(file);
    });
    ready.catch(() => images.delete(file));
    images.set(file, ready);
  }
  return ready;
}

function loadFont(id: string): Promise<string> {
  let ready = fonts.get(id);
  if (!ready) {
    const family = `Poster-${id.replace(/[^a-z0-9]/gi, '')}`;
    ready = new FontFace(family, `url(${fontUrl(id)})`).load().then((face) => {
      document.fonts.add(face);
      return family;
    });
    ready.catch(() => fonts.delete(id));
    fonts.set(id, ready);
  }
  return ready;
}

/** Names of every file the layers use, for loading and for noticing changes. */
export function assetNames(layers: readonly Layer[]) {
  const image = new Set<string>();
  const font = new Set<string>();
  for (const l of layers) {
    if (l.type === 'image') image.add(l.file);
    else if (l.type !== 'pattern') font.add(l.font);
  }
  return { images: [...image].sort(), fonts: [...font].sort() };
}

/** Loads each picture and font once, however often this is called. */
export async function loadPosterAssets(layers: readonly Layer[]): Promise<PosterAssets> {
  const names = assetNames(layers);
  const [imgs, fams] = await Promise.all([
    Promise.all(names.images.map(async (n) => [n, await loadImage(n)] as const)),
    Promise.all(names.fonts.map(async (n) => [n, await loadFont(n)] as const)),
  ]);
  return { images: new Map(imgs), fonts: new Map(fams) };
}

function newLayer(width = POSTER_SIZE, height = POSTER_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw the poster.');
  return [canvas, ctx];
}

/** Keeps the most recent few results, so dragging a layer does not repeat slow work. */
class Recent<T> {
  private items = new Map<string, T>();
  constructor(private limit: number) {}
  get(key: string, make: () => T): T {
    const found = this.items.get(key);
    const value = found ?? make();
    this.items.delete(key);
    this.items.set(key, value);
    if (this.items.size > this.limit) this.items.delete(this.items.keys().next().value as string);
    return value;
  }
}
const recoloured = new Recent<HTMLCanvasElement>(16);
const patterns = new Recent<HTMLCanvasElement>(4);

function hueToRgb(hue: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + hue / 60) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)];
}

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** The picture in the day's colour, keeping its own light and shade. */
function dailyPicture(image: HTMLImageElement, layer: ImageLayer, theme: PosterTheme): CanvasImageSource {
  const hue = theme.hue;
  if (!layer.daily || hue === null) return image;
  const { tint } = layer;
  return recoloured.get(`${layer.file}|${hue}|${theme.saturation}|${tint}`, () => {
    const [canvas, ctx] = newLayer(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const px = data.data;
    const [hr, hg, hb] = hueToRgb(hue);
    const hueLuma = luma(hr, hg, hb);
    const up = 1 - hueLuma;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const y = luma(r, g, b);
      let chroma = (Math.max(r, g, b) - Math.min(r, g, b)) * theme.saturation;
      if (tint > 0) chroma = Math.max(chroma, tint * theme.saturation * Math.min(y, 255 - y) * 1.6);
      // Stay inside 0..255 without shifting the hue.
      if (chroma * up > 255 - y) chroma = (255 - y) / up;
      if (chroma * hueLuma > y) chroma = y / hueLuma;
      px[i] = y + chroma * (hr - hueLuma);
      px[i + 1] = y + chroma * (hg - hueLuma);
      px[i + 2] = y + chroma * (hb - hueLuma);
    }
    ctx.putImageData(data, 0, 0);
    return canvas;
  });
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

/** Fine geometric line work, optionally kept inside one picture layer. */
function drawPattern(ctx: CanvasRenderingContext2D, layer: PatternLayer, assets: PosterAssets, options: PosterOptions) {
  const { pattern, theme, date } = options;
  if (pattern.id === 'none') return;
  const stroke = !layer.daily || theme.hue === null ? '#ffc26b' : theme.swatch;
  const clip = options.config.layers.find((l): l is ImageLayer => l.id === layer.clip && l.type === 'image');
  const clipImage = clip && assets.images.get(clip.file);
  const shape = clip ? `${clip.file},${clip.x},${clip.y},${clip.w},${clip.h}` : '';
  const key = `${pattern.id}|${stroke}|${date}|${shape}|${layer.bands}`;
  const art = patterns.get(key, () => {
    const rand = seededRandom(dayNumber(date) * 31);
    const [canvas, lctx] = newLayer();
    lctx.strokeStyle = stroke;
    lctx.lineWidth = 1.5;
    lctx.beginPath();
    tracePattern(lctx, pattern.id, 54 + Math.round(rand() * 4) * 9);
    lctx.stroke();
    if (clip && clipImage) {
      lctx.globalCompositeOperation = 'destination-in';
      lctx.drawImage(clipImage, clip.x, clip.y, clip.w, clip.h);
    }
    const data = lctx.getImageData(0, 0, POSTER_SIZE, POSTER_SIZE);
    const px = data.data;
    for (let y = 0; y < POSTER_SIZE; y++) {
      // Strong at the top, fading out before the columns; back again on the floor.
      const wall = Math.min(1, Math.max(0, (300 - y) / 90));
      const floor = Math.min(1, Math.max(0, (y - 815) / 60));
      const strength = layer.bands ? wall * 0.42 + floor * 0.3 : 0.4;
      for (let x = 0; x < POSTER_SIZE; x++) px[(y * POSTER_SIZE + x) * 4 + 3] *= strength;
    }
    lctx.putImageData(data, 0, 0);
    return canvas;
  });
  ctx.drawImage(art, 0, 0);
}

const dateLabel = (date: string) =>
  new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

/** What a writing layer says, one entry per line. Null when its prayer time is missing. */
function wording(layer: TypeLayer, date: string, times: PrayerTimesMap): string[] | null {
  if (layer.type === 'text') return [layer.text];
  if (layer.type === 'date') return [dateLabel(date)];
  const time = toPosterTime(times[layer.prayer]);
  if (!time) return null;
  if (layer.format === 'stacked') return time;
  const suffix = layer.ampm ? (Number(times[layer.prayer].slice(0, 2)) >= 12 ? ' pm' : ' am') : '';
  return [time.join(':') + suffix];
}

const stackedWidth = (layer: TypeLayer) =>
  layer.type === 'time' && layer.format === 'stacked' ? layer.size * DIGIT_WIDTH_RATIO : POSTER_SIZE * 2;

function drawType(ctx: CanvasRenderingContext2D, layer: TypeLayer, assets: PosterAssets, options: PosterOptions) {
  const lines = wording(layer, options.date, options.times);
  if (!lines) throw new Error(`The ${layer.prayer} time is missing for this date.`);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${layer.size}px ${assets.fonts.get(layer.font) ?? 'serif'}`;
  ctx.fillStyle = layer.daily ? options.theme.swatch : layer.color;
  if (layer.shadow > 0) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(layer.shadowColor.slice(i, i + 2), 16));
    ctx.shadowColor = `rgba(${r},${g},${b},${layer.shadow})`;
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 1;
  }
  lines.forEach((text, i) => ctx.fillText(text, layer.x, layer.y + i * layer.gap, stackedWidth(layer)));
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

let ruler: CanvasRenderingContext2D | null = null;

/** The rectangle a layer covers, for selecting and outlining it. */
export function layerBox(layer: Layer, assets: PosterAssets, date: string, times: PrayerTimesMap): Box {
  if (layer.type === 'image') return { x: layer.x, y: layer.y, w: layer.w, h: layer.h };
  if (layer.type === 'pattern') return { x: 0, y: 0, w: POSTER_SIZE, h: POSTER_SIZE };
  ruler ??= newLayer(1, 1)[1];
  ruler.font = `${layer.size}px ${assets.fonts.get(layer.font) ?? 'serif'}`;
  const measure = ruler;
  const lines = wording(layer, date, times) ?? ['00:00'];
  const w = Math.max(24, Math.min(stackedWidth(layer), ...[Math.max(...lines.map((t) => measure.measureText(t).width))]));
  const top = layer.y - layer.size * 0.82;
  return { x: layer.x - w / 2, y: top, w, h: layer.size * 1.02 + (lines.length - 1) * layer.gap };
}

export interface PosterOptions {
  date: string;
  times: PrayerTimesMap;
  theme: PosterTheme;
  pattern: PosterPattern;
  config: PosterConfig;
}

export function renderPoster(canvas: HTMLCanvasElement, assets: PosterAssets, options: PosterOptions) {
  // Drawn aside first, so a poster with a missing time never reaches the screen.
  const [sheet, ctx] = newLayer();
  ctx.imageSmoothingQuality = 'high';
  for (const layer of options.config.layers) {
    if (!layer.visible || layer.opacity === 0) continue;
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    if (layer.type === 'image') {
      const image = assets.images.get(layer.file);
      if (image) {
        ctx.globalCompositeOperation = layer.blend;
        ctx.drawImage(dailyPicture(image, layer, options.theme), layer.x, layer.y, layer.w, layer.h);
      }
    } else if (layer.type === 'pattern') drawPattern(ctx, layer, assets, options);
    else drawType(ctx, layer, assets, options);
    ctx.restore();
  }
  if (canvas.width !== POSTER_SIZE) canvas.width = canvas.height = POSTER_SIZE;
  const out = canvas.getContext('2d');
  if (!out) throw new Error('This browser cannot draw the poster.');
  out.clearRect(0, 0, POSTER_SIZE, POSTER_SIZE);
  out.drawImage(sheet, 0, 0);
}
