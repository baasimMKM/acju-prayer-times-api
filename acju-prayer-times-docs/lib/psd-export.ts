import { POSTER_SIZE, renderPoster, type PosterOptions, type PosterAssets } from '@/lib/poster';
import type { Blend, Layer } from '@/lib/poster-config';

/** Name of the layer that shows where the times go. It is left out when the PSD comes back. */
export const GUIDE_NAME = 'Times preview (not saved)';

type PsdBlend = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft light' | 'hard light' | 'darken' | 'lighten' | 'color dodge' | 'color burn' | 'linear dodge';
const BLEND: Record<Blend, PsdBlend> = {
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
};

/** The poster's pictures and text as a layered PSD, in their original colours. Blank leaves out everything but the times. */
export async function posterToPsd(assets: PosterAssets, options: PosterOptions, blank = false): Promise<Blob> {
  const { writePsd } = await import('ag-psd');
  const { layers } = options.config;
  const draw = (show: Layer[]) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = POSTER_SIZE;
    renderPoster(canvas, assets, { ...options, config: { ...options.config, layers: show } });
    return canvas;
  };
  const plain = (l: Layer): Layer =>
    l.type === 'image' ? { ...l, visible: true, opacity: 1, daily: false, blend: 'source-over' } : { ...l, visible: true, opacity: 1, daily: false };

  const white = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = POSTER_SIZE;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, POSTER_SIZE, POSTER_SIZE);
    }
    return canvas;
  };
  const children = layers
    .filter(() => !blank)
    .filter((l) => l.type === 'image' || l.type === 'text')
    .map((l) => ({
      name: l.name,
      hidden: !l.visible,
      opacity: l.opacity,
      blendMode: l.type === 'image' ? BLEND[l.blend] : ('normal' as const),
      canvas: draw([plain(l)]),
      left: 0,
      top: 0,
      protected: {},
    }));
  if (!children.length) children.push({ name: 'Background', hidden: false, opacity: 1, blendMode: 'normal', canvas: white(), left: 0, top: 0, protected: {} });
  const guide = layers.filter((l) => l.visible && (l.type === 'time' || l.type === 'date'));
  if (guide.length) children.push({ name: GUIDE_NAME, hidden: true, opacity: 1, blendMode: 'normal', canvas: draw(guide), left: 0, top: 0, protected: { transparency: true, composite: true, position: true } });
  const data = writePsd({ width: POSTER_SIZE, height: POSTER_SIZE, children }, { trimImageData: true, noBackground: true });
  return new Blob([data], { type: 'image/vnd.adobe.photoshop' });
}
