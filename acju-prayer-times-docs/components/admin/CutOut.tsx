'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { POSTER_SIZE as SIZE } from '@/lib/poster';

const MARK: readonly [number, number, number] = [255, 43, 214];
const MARK_CSS = `rgb(${MARK.join(',')})`;
const button =
  'inline-flex items-center justify-center rounded-lg border border-fd-border px-3 py-2 text-sm transition-colors hover:bg-fd-accent disabled:opacity-40';

type Tool = 'pick' | 'brush';

function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot edit the picture.');
  return { canvas, ctx };
}

/** The marked part of the picture on its own, with a slightly soft edge. */
function cutOut(artwork: HTMLImageElement, marked: HTMLCanvasElement): Promise<Blob> {
  const out = layer();
  out.ctx.filter = 'blur(1px)';
  out.ctx.drawImage(marked, 0, 0);
  out.ctx.filter = 'none';
  out.ctx.globalCompositeOperation = 'source-in';
  out.ctx.drawImage(artwork, 0, 0, SIZE, SIZE);
  return new Promise((resolve, reject) =>
    out.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The part could not be saved.'))), 'image/png'),
  );
}

interface CutOutProps {
  artwork: HTMLImageElement;
  busy: boolean;
  onSave: (part: Blob) => void;
  onClose: () => void;
}

export function CutOut({ artwork, busy, onSave, onClose }: CutOutProps) {
  const view = useRef<HTMLCanvasElement>(null);
  const work = useRef<{ art: ImageData; marked: ReturnType<typeof layer> } | null>(null);
  const history = useRef<ImageData[]>([]);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<Tool>('pick');
  const [remove, setRemove] = useState(false);
  const [everywhere, setEverywhere] = useState(false);
  const [tolerance, setTolerance] = useState(24);
  const [brush, setBrush] = useState(50);
  const [undos, setUndos] = useState(0);
  const [empty, setEmpty] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const draw = useCallback(() => {
    const ctx = view.current?.getContext('2d');
    if (!ctx || !work.current) return;
    ctx.globalAlpha = 1;
    ctx.drawImage(artwork, 0, 0, SIZE, SIZE);
    ctx.globalAlpha = 0.6;
    ctx.drawImage(work.current.marked.canvas, 0, 0);
  }, [artwork]);

  const checkEmpty = useCallback(() => {
    if (!work.current) return;
    const px = work.current.marked.ctx.getImageData(0, 0, SIZE, SIZE).data;
    let found = false;
    for (let i = 3; i < px.length && !found; i += 16) found = px[i] > 128;
    setEmpty(!found);
  }, []);

  useEffect(() => {
    try {
      const art = layer();
      art.ctx.drawImage(artwork, 0, 0, SIZE, SIZE);
      const marked = layer();
      work.current = { art: art.ctx.getImageData(0, 0, SIZE, SIZE), marked };
      history.current = [];
      setUndos(0);
      draw();
      checkEmpty();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This browser cannot edit the picture.');
    }
  }, [artwork, draw, checkEmpty]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const remember = () => {
    if (!work.current) return;
    history.current.push(work.current.marked.ctx.getImageData(0, 0, SIZE, SIZE));
    if (history.current.length > 10) history.current.shift();
    setUndos(history.current.length);
  };
  const undo = () => {
    const before = history.current.pop();
    if (!before || !work.current) return;
    work.current.marked.ctx.putImageData(before, 0, 0);
    setUndos(history.current.length);
    draw();
    checkEmpty();
  };
  const clear = () => {
    if (!work.current) return;
    remember();
    work.current.marked.ctx.clearRect(0, 0, SIZE, SIZE);
    draw();
    checkEmpty();
  };

  /** Marks the touching pixels, or all pixels, whose colour is close to the one clicked. */
  const pick = (px: number, py: number) => {
    if (!work.current) return;
    const { art, marked } = work.current;
    const a = art.data;
    const at = (py * SIZE + px) * 4;
    const [r0, g0, b0] = [a[at], a[at + 1], a[at + 2]];
    const y0 = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
    const cb0 = b0 - y0;
    const cr0 = r0 - y0;
    const limit = tolerance * tolerance;
    // Light and shade count for less than hue, so a shaded pillar is picked as one thing.
    const close = (i: number) => {
      const y = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
      const dy = (y - y0) * 0.45;
      const db = (a[i + 2] - y - cb0) * 0.8;
      const dr = a[i] - y - cr0;
      return dy * dy + db * db + dr * dr <= limit;
    };
    const image = marked.ctx.getImageData(0, 0, SIZE, SIZE);
    const m = image.data;
    const set = (i: number) => {
      m[i] = MARK[0];
      m[i + 1] = MARK[1];
      m[i + 2] = MARK[2];
      m[i + 3] = remove ? 0 : 255;
    };
    if (everywhere) {
      for (let i = 0; i < a.length; i += 4) if (close(i)) set(i);
    } else {
      const seen = new Uint8Array(SIZE * SIZE);
      const stack = [py * SIZE + px];
      seen[stack[0]] = 1;
      const visit = (n: number) => {
        if (!seen[n] && close(n * 4)) {
          seen[n] = 1;
          stack.push(n);
        }
      };
      while (stack.length) {
        const n = stack.pop() as number;
        set(n * 4);
        const x = n % SIZE;
        if (x > 0) visit(n - 1);
        if (x < SIZE - 1) visit(n + 1);
        if (n >= SIZE) visit(n - SIZE);
        if (n < SIZE * (SIZE - 1)) visit(n + SIZE);
      }
    }
    marked.ctx.putImageData(image, 0, 0);
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    if (!work.current) return;
    const { ctx } = work.current.marked;
    ctx.globalCompositeOperation = remove ? 'destination-out' : 'source-over';
    ctx.strokeStyle = MARK_CSS;
    ctx.lineWidth = brush;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
  };

  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(SIZE - 1, Math.max(0, v));
    return { x: clamp(((e.clientX - box.left) * SIZE) / box.width), y: clamp(((e.clientY - box.top) * SIZE) / box.height) };
  };

  const save = async () => {
    if (!work.current) return;
    try {
      onSave(await cutOut(artwork, work.current.marked.canvas));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The part could not be saved.');
    }
  };

  const toggle = (active: boolean) => `${button} ${active ? 'border-fd-primary bg-fd-accent font-medium' : 'text-fd-muted-foreground'}`;

  return (
    <div role="dialog" aria-modal="true" aria-label="Cut out a part" className="fixed inset-0 z-50 overflow-y-auto bg-fd-background">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <canvas
          ref={view}
          width={SIZE}
          height={SIZE}
          aria-label="Your picture. Click a part to mark it."
          className="mx-auto aspect-square w-full max-w-[calc(100vh-3rem)] cursor-crosshair touch-none rounded-xl border border-fd-border"
          onPointerDown={(e) => {
            const p = point(e);
            remember();
            if (tool === 'pick') pick(Math.floor(p.x), Math.floor(p.y));
            else {
              e.currentTarget.setPointerCapture(e.pointerId);
              last.current = p;
              stroke(p, p);
            }
            draw();
          }}
          onPointerMove={(e) => {
            if (!last.current) return;
            const p = point(e);
            stroke(last.current, p);
            last.current = p;
            draw();
          }}
          onPointerUp={() => {
            last.current = null;
            checkEmpty();
          }}
          onPointerCancel={() => (last.current = null)}
        />
        <div className="space-y-5 text-sm">
          <div>
            <h2 className="text-lg font-semibold">Cut out a part</h2>
            <p className="mt-1 text-fd-muted-foreground">Mark the part in pink. It becomes its own layer, so you can give it the daily colour.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={tool === 'pick'} className={toggle(tool === 'pick')} onClick={() => setTool('pick')}>
              Click a part
            </button>
            <button type="button" aria-pressed={tool === 'brush'} className={toggle(tool === 'brush')} onClick={() => setTool('brush')}>
              Paint with brush
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!remove} className={toggle(!remove)} onClick={() => setRemove(false)}>
              Add
            </button>
            <button type="button" aria-pressed={remove} className={toggle(remove)} onClick={() => setRemove(true)}>
              Remove
            </button>
          </div>
          {tool === 'pick' ? (
            <>
              <label className="block">
                <span className="flex justify-between text-fd-muted-foreground">
                  How much to pick <span className="tabular-nums">{tolerance}</span>
                </span>
                <input type="range" min={4} max={90} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} className="mt-1 w-full accent-emerald-500" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="accent-emerald-500" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} />
                Pick this colour everywhere on the picture
              </label>
            </>
          ) : (
            <label className="block">
              <span className="flex justify-between text-fd-muted-foreground">
                Brush size <span className="tabular-nums">{brush}</span>
              </span>
              <input type="range" min={6} max={240} value={brush} onChange={(e) => setBrush(Number(e.target.value))} className="mt-1 w-full accent-emerald-500" />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!undos} onClick={undo}>
              Undo
            </button>
            <button type="button" className={button} disabled={empty} onClick={clear}>
              Clear all
            </button>
          </div>
          {error && (
            <p role="alert" className="text-red-500">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2 border-t border-fd-border pt-5">
            <button
              type="button"
              className="rounded-lg bg-fd-primary px-4 py-2 font-medium text-fd-primary-foreground disabled:opacity-40"
              disabled={busy || empty}
              onClick={save}
            >
              {busy ? 'Saving…' : 'Make a layer'}
            </button>
            <button type="button" className={button} onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
