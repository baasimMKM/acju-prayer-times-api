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

/** The poster's pictures and text as a miniPaint design, in their original colours. Blank keeps only the times preview. */
export async function posterToMiniPaint(assets: PosterAssets, options: PosterOptions, blank = false): Promise<string> {
  const layers: Record<string, unknown>[] = [];
  const data: { id: number; data: string }[] = [];
  const add = (name: string, picture: { data: string; w: number; h: number }, place: { x: number; y: number; w: number; h: number }, extra: { visible?: boolean; opacity?: number; composition?: string } = {}) => {
    const id = layers.length + 1;
    layers.push({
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
    data.push({ id, data: picture.data });
  };
  const drawn = (show: Layer[]) => {
    const [canvas] = blankCanvas();
    renderPoster(canvas, assets, { ...options, config: { ...options.config, layers: show } });
    return { data: canvas.toDataURL('image/png'), w: POSTER_SIZE, h: POSTER_SIZE };
  };
  const full = { x: 0, y: 0, w: POSTER_SIZE, h: POSTER_SIZE };

  for (const l of blank ? [] : options.config.layers) {
    if (l.type === 'image') add(l.name, await pictureData(l.file), l, { visible: l.visible, opacity: l.opacity, composition: l.blend });
    else if (l.type === 'text') add(l.name, drawn([{ ...l, visible: true, opacity: 1, daily: false }]), full, { visible: l.visible, opacity: l.opacity });
  }
  if (!layers.length) {
    const [canvas, ctx] = blankCanvas();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);
    add('Background', { data: canvas.toDataURL('image/png'), w: POSTER_SIZE, h: POSTER_SIZE }, full);
  }
  const times = options.config.layers.filter((l) => l.visible && (l.type === 'time' || l.type === 'date'));
  if (times.length) add(GUIDE_NAME, drawn(times), full, { visible: false });

  return JSON.stringify({
    info: { width: POSTER_SIZE, height: POSTER_SIZE, version: '4.16.0', layer_active: 1, guides: [] },
    user_fonts: {},
    layers,
    data,
  });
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
