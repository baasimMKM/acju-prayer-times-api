import { POSTER_SIZE, renderPoster, type PosterAssets, type PosterOptions } from '@/lib/poster';
import { BLENDS, imageUrl, type Blend, type ImageLayer, type Layer } from '@/lib/poster-config';
import { finishedParts, type PsdDesign, type PsdPicture } from '@/lib/psd-import';

/** Name of the layer that shows where the times go. It is left out when the design comes back. */
export const GUIDE_NAME = 'Times preview (not used)';

/** The parts of miniPaint this page uses. */
export interface MiniPaintWindow extends Window {
  Layers: {
    get_sorted_layers(): MiniLayer[];
    convert_layer_to_canvas(id: number, actualArea: boolean, canTrim: boolean): HTMLCanvasElement;
    convert_layers_to_canvas(ctx: CanvasRenderingContext2D, layerId?: number | null, preview?: boolean): void;
  };
  AppConfig: { WIDTH: number; HEIGHT: number };
  FileOpen: { load_json(data: unknown): Promise<unknown> };
  FileSave: { export_as_json(): string };
  State: { action_history: unknown[]; action_history_index: number };
}

interface MiniLayer {
  id: number;
  name: string;
  type: string | null;
  visible: boolean;
  opacity: number;
  composition: string;
}

function blankCanvas(w = POSTER_SIZE, h = POSTER_SIZE): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare the design.');
  return [canvas, ctx];
}

async function pictureData(file: string): Promise<{ data: string; w: number; h: number }> {
  const img = new Image();
  img.src = imageUrl(file);
  await img.decode();
  const [canvas, ctx] = blankCanvas(img.naturalWidth, img.naturalHeight);
  ctx.drawImage(img, 0, 0);
  return { data: canvas.toDataURL('image/png'), w: img.naturalWidth, h: img.naturalHeight };
}

type Place = { x: number; y: number; w: number; h: number };
type Picture = { data: string; w: number; h: number };
const FULL: Place = { x: 0, y: 0, w: POSTER_SIZE, h: POSTER_SIZE };

/** Collects layers, bottom first, and writes them as a miniPaint design. */
class Design {
  layers: Record<string, unknown>[] = [];
  data: { id: number; data: string }[] = [];

  add(name: string, picture: Picture, place: Place, extra: { visible?: boolean; opacity?: number; composition?: string } = {}) {
    const id = this.layers.length + 1;
    this.layers.push({
      id,
      parent_id: 0,
      name,
      type: 'image',
      x: Math.round(place.x),
      y: Math.round(place.y),
      width: Math.round(place.w),
      height: Math.round(place.h),
      width_original: picture.w,
      height_original: picture.h,
      visible: extra.visible ?? true,
      is_vector: false,
      hide_selection_if_active: false,
      opacity: Math.round((extra.opacity ?? 1) * 100),
      order: id,
      composition: extra.composition ?? 'source-over',
      rotate: 0,
      data: null,
      params: {},
      status: null,
      color: null,
      filters: [],
      render_function: null,
    });
    this.data.push({ id, data: picture.data });
  }

  /** Adds the hidden preview of where the times go. */
  guide(assets: PosterAssets | null | undefined, options: PosterOptions | null | undefined) {
    if (!assets || !options) return;
    const times = options.config.layers.filter((l) => l.visible && (l.type === 'time' || l.type === 'date'));
    if (times.length) this.add(GUIDE_NAME, drawLayers(assets, options, times), FULL, { visible: false });
  }

  toJson() {
    if (!this.layers.length) {
      const [canvas, ctx] = blankCanvas();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);
      this.add('Background', { data: canvas.toDataURL('image/png'), w: POSTER_SIZE, h: POSTER_SIZE }, FULL);
    }
    // Keep the times preview on top.
    const g = this.layers.findIndex((l) => l.name === GUIDE_NAME);
    if (g >= 0 && g !== this.layers.length - 1) {
      const [guide] = this.layers.splice(g, 1);
      this.layers.push(guide);
      this.layers.forEach((l, i) => (l.order = i + 1));
    }
    return JSON.stringify({
      info: { width: POSTER_SIZE, height: POSTER_SIZE, version: '4.16.0', layer_active: 1, guides: [] },
      user_fonts: {},
      layers: this.layers,
      data: this.data,
    });
  }
}

function drawLayers(assets: PosterAssets, options: PosterOptions, show: Layer[]): Picture {
  const [canvas] = blankCanvas();
  renderPoster(canvas, assets, { ...options, config: { ...options.config, layers: show } });
  return { data: canvas.toDataURL('image/png'), w: POSTER_SIZE, h: POSTER_SIZE };
}

/** The poster's pictures and text as a miniPaint design, in their original colours. Blank keeps only the times preview. */
export async function posterToMiniPaint(assets: PosterAssets, options: PosterOptions, blank = false): Promise<string> {
  const design = new Design();
  for (const l of blank ? [] : options.config.layers) {
    if (l.type === 'image') design.add(l.name, await pictureData(l.file), l, { visible: l.visible, opacity: l.opacity, composition: l.blend });
    else if (l.type === 'text')
      design.add(l.name, drawLayers(assets, options, [{ ...l, visible: true, opacity: 1, daily: false }]), FULL, { visible: l.visible, opacity: l.opacity });
  }
  design.guide(assets, options);
  return design.toJson();
}

/** A layered PSD, as read by readPsdLayers, as a miniPaint design. */
export function psdToMiniPaint(psd: PsdDesign, assets?: PosterAssets | null, options?: PosterOptions | null): string {
  if (!psd.layers.length) throw new Error('That PSD has no picture layers.');
  if (psd.layers.length > 60) throw new Error(`That PSD has ${psd.layers.length} layers. Merge some so there are 60 or fewer.`);
  const design = new Design();
  for (const l of psd.layers.filter((p) => p.name !== GUIDE_NAME)) {
    design.add(l.name, { data: l.canvas.toDataURL('image/png'), w: l.canvas.width, h: l.canvas.height }, l, {
      visible: l.visible,
      opacity: l.opacity,
      composition: l.blend,
    });
  }
  design.guide(assets, options);
  return design.toJson();
}

const PSD_BLEND: Record<string, string> = {
  'source-over': 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  'soft-light': 'soft light',
  'hard-light': 'hard light',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color dodge',
  'color-burn': 'color burn',
  lighter: 'linear dodge',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

/** The open design as a layered PSD. Effects are drawn into each layer. */
export async function miniPaintToPsd(w: MiniPaintWindow): Promise<Blob> {
  const { writePsd } = await import('ag-psd');
  const { WIDTH, HEIGHT } = w.AppConfig;
  const children = [...w.Layers.get_sorted_layers()]
    .reverse()
    .filter((l) => l.type && l.name !== GUIDE_NAME)
    .map((l) => ({
      name: (l.name || 'Layer').slice(0, 250),
      canvas: own(w.Layers.convert_layer_to_canvas(l.id, false, false)),
      left: 0,
      top: 0,
      hidden: !l.visible,
      opacity: (l.opacity ?? 100) / 100,
      blendMode: (PSD_BLEND[l.composition] ?? 'normal') as 'normal',
      clipping: l.composition === 'source-atop',
    }));
  const [whole, ctx] = blankCanvas(WIDTH, HEIGHT);
  w.Layers.convert_layers_to_canvas(ctx, null, false);
  const bytes = writePsd({ width: WIDTH, height: HEIGHT, children, canvas: whole }, { generateThumbnail: true });
  return new Blob([bytes], { type: 'image/vnd.adobe.photoshop' });
}

/** A copy in this page: canvases made by the editor stop working once its frame closes. */
function own(source: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, ctx] = blankCanvas(source.width, source.height);
  ctx.drawImage(source, 0, 0);
  return canvas;
}

/** Reads the open design, top layer last, with every effect drawn in. */
export function readMiniPaint(w: MiniPaintWindow): PsdDesign {
  const { WIDTH, HEIGHT } = w.AppConfig;
  const scale = POSTER_SIZE / Math.min(WIDTH, HEIGHT);
  const place = { x: (POSTER_SIZE - WIDTH * scale) / 2, y: (POSTER_SIZE - HEIGHT * scale) / 2, w: WIDTH * scale, h: HEIGHT * scale };
  const sorted = w.Layers.get_sorted_layers().filter((l) => l.type && l.name !== GUIDE_NAME);
  // miniPaint lists the top layer first.
  const bottomUp = [...sorted].reverse();
  const known = (c: string): c is Blend => (BLENDS as readonly string[]).includes(c);

  const layers: (PsdPicture & { mode: string })[] = bottomUp.map((l) => ({
    name: (l.name || 'Layer').slice(0, 60),
    mode: known(l.composition) && l.composition === 'source-over' ? 'normal' : l.composition,
    visible: l.visible,
    opacity: (l.opacity ?? 100) / 100,
    blend: known(l.composition) ? l.composition : 'source-over',
    ...place,
    canvas: own(w.Layers.convert_layer_to_canvas(l.id, false, false)),
  }));

  // Clipping and unusual blends only look right drawn together.
  if (!bottomUp.some((l) => !known(l.composition))) return { finished: false, layers };
  const [whole, ctx] = blankCanvas(WIDTH, HEIGHT);
  const guide = w.Layers.get_sorted_layers().find((l) => l.name === GUIDE_NAME);
  const shown = guide?.visible;
  if (guide) guide.visible = false;
  w.Layers.convert_layers_to_canvas(ctx, null, false);
  if (guide) guide.visible = Boolean(shown);
  return { finished: true, layers: finishedParts(whole, layers, place) };
}

export const isImageLayer = (l: Layer): l is ImageLayer => l.type === 'image';
