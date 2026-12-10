import type { Layer as PsdLayer } from 'ag-psd';
import { POSTER_SIZE } from '@/lib/poster';
import { GUIDE_NAME } from '@/lib/psd-export';
import type { Blend } from '@/lib/poster-config';

export interface PsdPicture {
  name: string;
  visible: boolean;
  opacity: number;
  blend: Blend;
  x: number;
  y: number;
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
}

export interface PsdDesign {
  /**
   * True when the design uses shadows, adjustments or anything else that only the editor can draw. It then comes as
   * one finished picture, with a copy of each layer's part of that picture on top, ready to be given the daily colour.
   */
  finished: boolean;
  layers: PsdPicture[];
}

export const FINISHED_NAME = 'Finished picture';

const BLEND: Record<string, Blend> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  'soft light': 'soft-light',
  'hard light': 'hard-light',
  darken: 'darken',
  lighten: 'lighten',
  'color dodge': 'color-dodge',
  'color burn': 'color-burn',
  'linear dodge': 'lighter',
};

type Placed = PsdPicture & { mode: string };

const usable = (l: PsdLayer) => Boolean(l.canvas && l.canvas.width && l.canvas.height);
const hasEffects = (l: PsdLayer) =>
  Boolean(l.effects) &&
  !l.effects?.disabled &&
  Object.values(l.effects ?? {}).some((e) => (Array.isArray(e) ? e.some((x) => x?.enabled) : typeof e === 'object' && e !== null && 'enabled' in e && e.enabled));

/** Reads a layered PSD, bottom layer first, fitted to the poster. */
export async function readPsdLayers(file: File): Promise<PsdDesign> {
  const { readPsd } = await import('ag-psd');
  let psd: ReturnType<typeof readPsd>;
  try {
    psd = readPsd(await file.arrayBuffer(), { skipThumbnail: true });
  } catch {
    throw new Error('That PSD could not be read. Save it again from Photocraft or Photoshop in RGB colour.');
  }
  const scale = POSTER_SIZE / Math.min(psd.width, psd.height);
  const dx = (POSTER_SIZE - psd.width * scale) / 2;
  const dy = (POSTER_SIZE - psd.height * scale) / 2;
  const layers: Placed[] = [];
  let special = false;
  let guideShown = false;

  const visit = (list: PsdLayer[], visible: boolean, opacity: number) => {
    for (const l of list) {
      const shown = visible && !l.hidden;
      const alpha = opacity * (l.opacity ?? 1);
      const mode = l.blendMode ?? 'normal';
      const name = l.name || 'Layer';
      if (name === GUIDE_NAME) {
        guideShown ||= shown;
        continue;
      }
      if (shown && (hasEffects(l) || l.clipping || l.adjustment || !(mode in BLEND || mode === 'pass through'))) special = true;
      if (l.children) {
        if (shown && (l.mask || !['pass through', 'normal'].includes(mode))) special = true;
        visit(l.children, shown, alpha);
        continue;
      }
      if (!usable(l)) {
        // A fill or shape the file holds only as instructions.
        if (shown && (l.vectorFill || l.adjustment || l.text)) special = true;
        continue;
      }
      const canvas = l.canvas as HTMLCanvasElement;
      layers.push({
        name,
        mode,
        visible: shown,
        opacity: alpha * (l.fillOpacity ?? 1),
        blend: BLEND[mode] ?? 'source-over',
        x: (l.left ?? 0) * scale + dx,
        y: (l.top ?? 0) * scale + dy,
        w: canvas.width * scale,
        h: canvas.height * scale,
        canvas: prepare(l, scale),
      });
    }
  };
  visit(psd.children ?? [], true, 1);

  const whole = psd.canvas as HTMLCanvasElement | undefined;
  if (!special || !whole) return { finished: false, layers };
  if (guideShown)
    throw new Error(`In Photocraft, hide the layer called "${GUIDE_NAME}" (click its eye), then press Use in poster again.`);
  return { finished: true, layers: finishedParts(whole, layers, { x: dx, y: dy, w: psd.width * scale, h: psd.height * scale }) };
}

function sheet(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot open the PSD.');
  return [canvas, ctx];
}

/** The finished picture, then each layer's own part of it, leaving out what other layers cover. */
function finishedParts(whole: HTMLCanvasElement, layers: Placed[], place: { x: number; y: number; w: number; h: number }): PsdPicture[] {
  const [base, bctx] = sheet();
  bctx.imageSmoothingQuality = 'high';
  bctx.fillStyle = '#fff';
  bctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);
  bctx.drawImage(whole, place.x, place.y, place.w, place.h);
  const full = { visible: true, opacity: 1, blend: 'source-over' as const, x: 0, y: 0, w: POSTER_SIZE, h: POSTER_SIZE };
  const parts: PsdPicture[] = [];
  const [cover, cctx] = sheet();
  // From the top down, so what is in front is known.
  for (const l of [...layers].reverse()) {
    if (!l.visible || l.opacity < 0.02) continue;
    const [part, ctx] = sheet();
    ctx.globalAlpha = l.opacity;
    ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h);
    ctx.globalAlpha = 1;
    if (l.mode === 'normal') {
      const [own, octx] = sheet();
      octx.drawImage(part, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(cover, 0, 0);
      cctx.drawImage(own, 0, 0);
    } else {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(cover, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-in';
    ctx.drawImage(base, 0, 0);
    const px = ctx.getImageData(0, 0, POSTER_SIZE, POSTER_SIZE).data;
    let seen = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 12) seen++;
    if (seen > 60) parts.unshift({ ...full, name: l.name, canvas: part });
  }
  return [{ ...full, name: FINISHED_NAME, canvas: base }, ...parts];
}

/** Applies the layer's mask and drops detail finer than the poster can show. */
function prepare(l: PsdLayer, scale: number): HTMLCanvasElement {
  const source = l.canvas as HTMLCanvasElement;
  const k = Math.min(1, scale);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(source.width * k));
  out.height = Math.max(1, Math.round(source.height * k));
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, out.width, out.height);
  const mask = l.mask;
  if (mask?.canvas && !mask.disabled) {
    // A PSD mask is grey: white shows, black hides.
    const m = document.createElement('canvas');
    m.width = out.width;
    m.height = out.height;
    const mctx = m.getContext('2d');
    if (mctx) {
      const outside = mask.defaultColor ?? 0;
      mctx.fillStyle = `rgb(${outside},${outside},${outside})`;
      mctx.fillRect(0, 0, m.width, m.height);
      const mx = ((mask.left ?? 0) - (l.left ?? 0)) * k;
      const my = ((mask.top ?? 0) - (l.top ?? 0)) * k;
      mctx.drawImage(mask.canvas as HTMLCanvasElement, mx, my, mask.canvas.width * k, mask.canvas.height * k);
      const grey = mctx.getImageData(0, 0, m.width, m.height);
      for (let i = 0; i < grey.data.length; i += 4) grey.data[i + 3] = grey.data[i];
      mctx.putImageData(grey, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(m, 0, 0);
    }
  }
  return out;
}
