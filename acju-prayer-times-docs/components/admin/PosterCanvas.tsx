'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { layerBox, POSTER_SIZE, renderPoster, type Box, type PosterAssets, type PosterOptions } from '@/lib/poster';
import type { Layer } from '@/lib/poster-config';

/** Moves or scales a layer. Scaling keeps (cx, cy) where it is. */
export function moved(l: Layer, dx: number, dy: number): Layer {
  return l.type === 'pattern' ? l : { ...l, x: Math.round(l.x + dx), y: Math.round(l.y + dy) };
}
export function scaled(l: Layer, f: number, cx: number, cy: number): Layer {
  if (l.type === 'pattern') return l;
  const x = Math.round(cx + (l.x - cx) * f);
  const y = Math.round(cy + (l.y - cy) * f);
  if (l.type === 'image') return { ...l, x, y, w: Math.max(8, Math.round(l.w * f)), h: Math.max(8, Math.round(l.h * f)) };
  return { ...l, x, y, size: Math.max(8, Math.round(l.size * f)), gap: Math.round(l.gap * f) };
}

type Guide = { axis: 'x' | 'y'; at: number };
const SNAP = 7;

interface PosterCanvasProps {
  assets: PosterAssets | null;
  /** Null when there are no prayer times for the previewed date. */
  options: PosterOptions | null;
  selected: readonly string[];
  onSelect: (ids: string[]) => void;
  /** Called while dragging, with the layers as they were when the drag began. */
  onDrag: (layers: Layer[], first: boolean) => void;
  /** Shows a loading sign while new pictures arrive. The last drawing stays, dimmed. */
  loading?: string | null;
}

export function PosterCanvas({ assets, options, selected, onSelect, onDrag, loading }: PosterCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const drag = useRef<{
    start: { x: number; y: number };
    layers: Layer[];
    ids: string[];
    scale: { cx: number; cy: number; from: number } | null;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    if (!assets || !options) return;
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      try {
        renderPoster(canvas.current, assets, options);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The poster could not be drawn.');
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [assets, options]);

  const layers = useMemo(() => options?.config.layers ?? [], [options]);
  const boxes = useMemo(() => {
    const map = new Map<string, Box>();
    if (assets && options) for (const l of layers) map.set(l.id, layerBox(l, assets, options.date, options.times));
    return map;
  }, [assets, options, layers]);

  const point = (e: PointerEvent<Element>) => {
    const box = (canvas.current as HTMLCanvasElement).getBoundingClientRect();
    return { x: ((e.clientX - box.left) * POSTER_SIZE) / box.width, y: ((e.clientY - box.top) * POSTER_SIZE) / box.height };
  };
  const hit = (p: { x: number; y: number }) =>
    [...layers].reverse().find((l) => {
      const b = boxes.get(l.id);
      return l.visible && !l.locked && l.type !== 'pattern' && b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    })?.id ?? null;

  const union = (ids: readonly string[], of: (id: string) => Box | undefined = (id) => boxes.get(id)): Box | null => {
    const list = ids.map(of).filter((b): b is Box => b !== undefined);
    if (!list.length) return null;
    const x = Math.min(...list.map((b) => b.x));
    const y = Math.min(...list.map((b) => b.y));
    return { x, y, w: Math.max(...list.map((b) => b.x + b.w)) - x, h: Math.max(...list.map((b) => b.y + b.h)) - y };
  };

  const startDrag = (e: PointerEvent<Element>, ids: string[], scale: boolean) => {
    const start = point(e);
    const box = union(ids);
    const cx = box ? box.x + box.w / 2 : 0;
    const cy = box ? box.y + box.h / 2 : 0;
    drag.current = {
      start,
      layers,
      ids: ids.filter((id) => !layers.find((l) => l.id === id)?.locked),
      scale: scale ? { cx, cy, from: Math.max(10, Math.hypot(start.x - cx, start.y - cy)) } : null,
      moved: false,
    };
    startBoxes.current = boxes;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const startBoxes = useRef<Map<string, Box>>(new Map());

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const p = point(e);
    const id = hit(p);
    // A drag that starts inside the current selection moves the selection.
    const inSelection = id !== null && selected.includes(id);
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      if (id) onSelect(inSelection ? selected.filter((s) => s !== id) : [...selected, id]);
      return;
    }
    if (!id) {
      onSelect([]);
      return;
    }
    const ids = inSelection ? [...selected] : [id];
    if (!inSelection) onSelect(ids);
    startDrag(e, ids, false);
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = point(e);
    const d = drag.current;
    if (!d) {
      const over = hit(p);
      if (over !== hover) setHover(over);
      return;
    }
    const first = !d.moved;
    if (d.scale) {
      const f = Math.max(0.05, Math.hypot(p.x - d.scale.cx, p.y - d.scale.cy) / d.scale.from);
      const { cx, cy } = d.scale;
      d.moved = true;
      onDrag(
        d.layers.map((l) => (d.ids.includes(l.id) ? scaled(l, f, cx, cy) : l)),
        first,
      );
      return;
    }
    let dx = p.x - d.start.x;
    let dy = p.y - d.start.y;
    if (first && Math.hypot(dx, dy) < 3) return;
    d.moved = true;

    // Snap the selection's edges and middle to the poster and to other layers. Alt turns it off.
    const lines: Guide[] = [];
    const box = union(d.ids, (id) => startBoxes.current.get(id));
    if (box && !e.altKey) {
      const others = d.layers
        .filter((l) => l.visible && !d.ids.includes(l.id) && l.type !== 'pattern')
        .map((l) => startBoxes.current.get(l.id))
        .filter((b): b is Box => b !== undefined && b.w < POSTER_SIZE * 0.95);
      const snap = (from: number, size: number, shift: number, targets: number[]) => {
        let best: { off: number; at: number } | null = null;
        for (const edge of [from + size / 2, from, from + size])
          for (const at of targets) {
            const off = at - (edge + shift);
            if (Math.abs(off) <= SNAP && (!best || Math.abs(off) < Math.abs(best.off) - 0.01)) best = { off, at };
          }
        return best;
      };
      const sx = snap(box.x, box.w, dx, [540, 0, 1080, ...others.flatMap((b) => [b.x + b.w / 2, b.x, b.x + b.w])]);
      const sy = snap(box.y, box.h, dy, [540, 0, 1080, ...others.flatMap((b) => [b.y + b.h / 2, b.y, b.y + b.h])]);
      if (sx) {
        dx += sx.off;
        lines.push({ axis: 'x', at: sx.at });
      }
      if (sy) {
        dy += sy.off;
        lines.push({ axis: 'y', at: sy.at });
      }
    }
    setGuides(lines);
    onDrag(
      d.layers.map((l) => (d.ids.includes(l.id) ? moved(l, dx, dy) : l)),
      first,
    );
  };
  const onUp = () => {
    drag.current = null;
    setGuides([]);
  };

  const style = (b: Box) => ({
    left: `${b.x / 10.8}%`,
    top: `${b.y / 10.8}%`,
    width: `${b.w / 10.8}%`,
    height: `${b.h / 10.8}%`,
  });
  const selection = union(selected.filter((id) => layers.find((l) => l.id === id)?.type !== 'pattern'));
  const canScale = selection !== null && selected.some((id) => !layers.find((l) => l.id === id)?.locked);

  return (
    <div
      className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-xl border border-fd-border bg-fd-card"
      style={{ cursor: hover ? 'move' : undefined }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => setHover(null)}
    >
      <canvas
        ref={canvas}
        width={POSTER_SIZE}
        height={POSTER_SIZE}
        role="img"
        aria-label="Poster preview"
        className={`h-full w-full transition-opacity ${loading ? 'opacity-40' : ''} ${!loading && (error || !options) ? 'invisible' : ''}`}
      />
      {loading && (
        <p role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-8 text-center text-sm font-medium text-white">
          <span aria-hidden className="size-8 animate-spin rounded-full border-4 border-white/30 border-t-white" />
          <span className="rounded-md bg-black/60 px-3 py-1">{loading}</span>
        </p>
      )}
      {!loading && (error || !options) && (
        <p role="alert" className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-fd-muted-foreground">
          {error ?? 'There are no prayer times for this date.'}
        </p>
      )}
      {options && !error && !loading && (
        <>
          {hover && !selected.includes(hover) && boxes.get(hover) && (
            <div aria-hidden className="pointer-events-none absolute border border-dashed border-sky-300" style={style(boxes.get(hover) as Box)} />
          )}
          {selected.length > 1 &&
            selected.map((id) => {
              const b = boxes.get(id);
              return b && <div key={id} aria-hidden className="pointer-events-none absolute border border-sky-400/70" style={style(b)} />;
            })}
          {selection && (
            <div className="pointer-events-none absolute border-2 border-sky-400" style={style(selection)}>
              {canScale &&
                (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <div
                    key={corner}
                    data-corner={corner}
                    className="pointer-events-auto absolute h-3.5 w-3.5 rounded-sm border border-sky-600 bg-white"
                    style={{
                      cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize',
                      left: corner.endsWith('w') ? -8 : undefined,
                      right: corner.endsWith('e') ? -8 : undefined,
                      top: corner.startsWith('n') ? -8 : undefined,
                      bottom: corner.startsWith('s') ? -8 : undefined,
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      startDrag(e, [...selected], true);
                    }}
                  />
                ))}
            </div>
          )}
          {guides.map((g) => (
            <div
              key={g.axis}
              aria-hidden
              className="pointer-events-none absolute bg-pink-500"
              style={g.axis === 'x' ? { left: `${g.at / 10.8}%`, top: 0, bottom: 0, width: 1 } : { top: `${g.at / 10.8}%`, left: 0, right: 0, height: 1 }}
            />
          ))}
        </>
      )}
    </div>
  );
}
