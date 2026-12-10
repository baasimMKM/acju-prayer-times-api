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

const BLEND: Record<string, Blend> = {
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

/** Reads a layered PSD, bottom layer first, fitted to the poster. */
export async function readPsdLayers(file: File): Promise<{ layers: PsdPicture[]; skipped: string[]; styled: string[] }> {
  const { readPsd } = await import('ag-psd');
  let psd: ReturnType<typeof readPsd>;
  try {
    psd = readPsd(await file.arrayBuffer(), { skipThumbnail: true, skipCompositeImageData: true });
  } catch {
    throw new Error('That PSD could not be read. Save it again from Photocraft or Photoshop in RGB colour.');
  }
  const scale = POSTER_SIZE / Math.min(psd.width, psd.height);
  const dx = (POSTER_SIZE - psd.width * scale) / 2;
  const dy = (POSTER_SIZE - psd.height * scale) / 2;
  const layers: PsdPicture[] = [];
  const skipped: string[] = [];
  const styled: string[] = [];

  const visit = (list: PsdLayer[], visible: boolean, opacity: number) => {
    for (const l of list) {
      const shown = visible && !l.hidden;
      const alpha = opacity * (l.opacity ?? 1);
      if (l.children) {
        visit(l.children, shown, alpha);
        continue;
      }
      const name = l.name || 'Layer';
      if (name === GUIDE_NAME) continue;
      if (l.effects && !l.effects.disabled && Object.values(l.effects).some((e) => (Array.isArray(e) ? e.some((x) => x?.enabled) : typeof e === 'object' && e?.enabled))) styled.push(name);
      if (!l.canvas || !l.canvas.width || !l.canvas.height) {
        skipped.push(name);
        continue;
      }
      const left = l.left ?? 0;
      const top = l.top ?? 0;
      layers.push({
        name,
        visible: shown,
        opacity: alpha * (l.fillOpacity ?? 1),
        blend: BLEND[l.blendMode ?? ''] ?? 'source-over',
        x: left * scale + dx,
        y: top * scale + dy,
        w: l.canvas.width * scale,
        h: l.canvas.height * scale,
        canvas: prepare(l, scale),
      });
    }
  };
  visit(psd.children ?? [], true, 1);
  return { layers, skipped, styled };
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
