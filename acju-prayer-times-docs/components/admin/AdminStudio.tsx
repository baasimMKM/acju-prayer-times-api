'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import {
  loadPosterAssets,
  patternForDate,
  POSTER_SIZE,
  renderPoster,
  themeForDate,
  type PosterAssets,
} from '@/lib/poster';
import { POSTER_PATTERNS } from '@/lib/poster-themes';
import {
  DEFAULT_CONFIG,
  normalizeConfig,
  POSTER_FONTS,
  SLOT_KEYS,
  SLOT_LABELS,
  timesUrl,
  type PosterConfig,
  type SlotKey,
  type ThemeConfig,
} from '@/lib/poster-config';
import { daysInYear, parseTimetable, toCsv, type YearTimes } from '@/lib/poster-times';
import { getColomboNow } from '@/lib/prayer-times';

type Tab = 'design' | 'numbers' | 'colours' | 'times';
const TABS: ReadonlyArray<[Tab, string]> = [
  ['design', 'Design'],
  ['numbers', 'Numbers and text'],
  ['colours', 'Colours'],
  ['times', 'Prayer times'],
];
type Target = SlotKey | 'date' | `text-${number}`;
const button =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-fd-border px-3 py-2 text-sm transition-colors hover:bg-fd-accent disabled:opacity-40';

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-fd-border py-5 first:border-t-0 first:pt-0">
      <div>
        <h2 className="text-sm font-medium">{title}</h2>
        {hint && <p className="mt-1 text-sm text-fd-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between text-fd-muted-foreground">
        {props.label}
        <span className="tabular-nums">{props.max <= 2 ? `${Math.round(props.value * 100)}%` : Math.round(props.value)}</span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="mt-1 w-full accent-emerald-500"
      />
    </label>
  );
}

function FileButton(props: { label: string; accept: string; disabled?: boolean; onFile: (file: File) => void }) {
  return (
    <label className={`${button} focus-within:ring-2 ${props.disabled ? 'pointer-events-none opacity-40' : ''}`}>
      {props.label}
      <input
        type="file"
        accept={props.accept}
        disabled={props.disabled}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) props.onFile(file);
        }}
      />
    </label>
  );
}

function hslToHex(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function hexToTheme(hex: string): { hue: number; saturation: number } {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const c = max - Math.min(r, g, b);
  const hue = c === 0 ? 0 : max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { hue: Math.round(hue * 60), saturation: max === 0 ? 0 : Math.round((c / max) * 110) / 100 };
}

async function readError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? 'Something went wrong. Try again.';
}

/** Fits any picture to the 1080×1080 poster, then keeps it under the upload limit. */
async function preparePicture(file: File, keepTransparency: boolean): Promise<{ blob: Blob; cropped: boolean }> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That file is not a picture this browser can read. Use a PNG or JPG.');
  });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = POSTER_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot read the picture.');
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, POSTER_SIZE, POSTER_SIZE);
  const cropped = Math.abs(bitmap.width - bitmap.height) > 2;
  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode('image/png');
  if (blob && blob.size > 3_800_000) blob = await encode(keepTransparency ? 'image/webp' : 'image/jpeg', 0.95);
  if (!blob) throw new Error('That picture could not be prepared. Try a PNG or JPG.');
  return { blob, cropped };
}

export function AdminStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ target: Target; x: number; y: number } | null>(null);
  const [saved, setSaved] = useState<PosterConfig | null>(null);
  const [draft, setDraft] = useState<PosterConfig>(DEFAULT_CONFIG);
  const [previous, setPrevious] = useState<PosterConfig | null>(null);
  const [hasStore, setHasStore] = useState(true);
  const [assets, setAssets] = useState<PosterAssets | null>(null);
  const [year, setYear] = useState<{ key: string; times: YearTimes } | null>(null);
  const [tab, setTab] = useState<Tab>('design');
  const [date, setDate] = useState('');
  const [previewTheme, setPreviewTheme] = useState<string | null>(null);
  const [level, setLevel] = useState(false);
  const [hover, setHover] = useState<Target | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [drawError, setDrawError] = useState<string | null>(null);

  const dirty = useMemo(() => saved !== null && JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);
  const patch = (change: Partial<PosterConfig>) => {
    setMessage(null);
    setDraft((d) => ({ ...d, ...change }));
  };
  const fail = (err: unknown) =>
    setMessage({ text: err instanceof Error && !(err instanceof TypeError) ? err.message : 'Could not connect. Try again.', bad: true });

  useEffect(() => {
    setDate(getColomboNow().dateStr);
    fetch('/api/admin/config', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401) return window.location.reload();
        if (!res.ok) throw new Error(await readError(res));
        const body = (await res.json()) as { config: unknown; previous: unknown; storeReady: boolean };
        const config = normalizeConfig(body.config);
        setSaved(config);
        setDraft(config);
        setPrevious(body.previous ? normalizeConfig(body.previous) : null);
        setHasStore(body.storeReady);
      })
      .catch(fail);
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    let live = true;
    loadPosterAssets({ artwork: draft.artwork, lettering: draft.lettering, font: draft.font })
      .then((a) => live && setAssets(a))
      .catch(() => live && setMessage({ text: 'The design or font could not be loaded.', bad: true }));
    return () => {
      live = false;
    };
  }, [draft.artwork, draft.lettering, draft.font]);

  const yearUrl = date ? timesUrl(draft, date.slice(0, 4)) : '';
  useEffect(() => {
    if (!yearUrl) return;
    let live = true;
    fetch(yearUrl)
      .then(async (res) => (res.ok ? ((await res.json()) as YearTimes) : {}))
      .catch(() => ({}) as YearTimes)
      .then((times) => live && setYear({ key: yearUrl, times }));
    return () => {
      live = false;
    };
  }, [yearUrl]);

  const enabled = draft.themes.filter((t) => t.enabled);
  const theme =
    draft.themes.find((t) => t.id === previewTheme) ??
    (date && enabled.length ? themeForDate(date, draft.mode, enabled) : draft.themes[0]);
  const dayTimes = year && year.key === yearUrl ? year.times[date] : undefined;

  useEffect(() => {
    if (!assets || !canvasRef.current || !date || !year || year.key !== yearUrl) return;
    if (!dayTimes) {
      setDrawError('There are no prayer times for this date.');
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (!canvasRef.current) return;
      try {
        renderPoster(canvasRef.current, assets, {
          date,
          times: dayTimes,
          theme,
          pattern: patternForDate(date, draft.patterns),
          config: draft,
        });
        setDrawError(null);
      } catch (err) {
        setDrawError(err instanceof Error ? err.message : 'The poster could not be drawn.');
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [assets, date, year, yearUrl, dayTimes, theme, draft]);

  const upload = useCallback(async (body: Blob | string, type: string) => {
    const res = await fetch('/api/admin/upload', { method: 'POST', headers: { 'Content-Type': type }, body });
    if (res.status === 401) throw new Error('You were signed out. Reload the page and sign in again.');
    if (!res.ok) throw new Error(await readError(res));
    return (await res.json()) as { name: string; year?: string };
  }, []);

  const uploadPicture = async (file: File, kind: 'artwork' | 'lettering') => {
    setBusy('Uploading…');
    setMessage(null);
    try {
      const { blob, cropped } = await preparePicture(file, kind === 'lettering');
      const { name } = await upload(blob, blob.type);
      const note = cropped ? ' It was not square, so the edges were cropped.' : '';
      if (kind === 'artwork') {
        // A new picture normally includes its own titles, and its arches are somewhere else.
        patch({ artwork: name, lettering: 'none', colourArea: 'none', patterns: [] });
        setTab('numbers');
        setMessage({ text: `Design uploaded.${note} Now drag each time to its place on the poster, then publish.` });
      } else {
        patch({ lettering: name });
        setMessage({ text: `Titles uploaded.${note}` });
      }
    } catch (err) {
      fail(err);
    }
    setBusy(null);
  };

  const uploadTimes = async (file: File) => {
    setBusy('Checking the timetable…');
    setMessage(null);
    try {
      const { year: y, times } = parseTimetable(await file.text());
      const count = Object.keys(times).length;
      const { name } = await upload(JSON.stringify(times), 'application/json');
      patch({ times: { ...draft.times, [y]: name } });
      setDate(Object.keys(times).sort()[0]);
      const short = daysInYear(Number(y)) - count;
      setMessage({
        text: `${y} timetable ready: ${count} days${short > 0 ? `, ${short} days missing` : ', complete'}. Check the preview, then publish.`,
        bad: short > 0,
      });
    } catch (err) {
      fail(err);
    }
    setBusy(null);
  };

  const publish = async () => {
    setBusy('Publishing…');
    setMessage(null);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.status === 401) throw new Error('You were signed out. Reload the page and sign in again.');
      if (!res.ok) throw new Error(await readError(res));
      const body = (await res.json()) as { config: unknown; previous: unknown };
      const config = normalizeConfig(body.config);
      setSaved(config);
      setDraft(config);
      setPrevious(normalizeConfig(body.previous));
      setMessage({ text: 'Published. Staff will see it within a minute.' });
    } catch (err) {
      fail(err);
    }
    setBusy(null);
  };

  const signOut = async () => {
    await fetch('/api/admin/login', { method: 'DELETE' }).catch(() => undefined);
    window.location.reload();
  };

  const gap = draft.slots.fajr.minuteY - draft.slots.fajr.hourY;
  const shown = SLOT_KEYS.filter((k) => draft.slots[k].show);

  const moveTarget = (target: Target, dx: number, dy: number) => {
    const clamp = (v: number) => Math.round(Math.min(1080, Math.max(20, v)));
    setMessage(null);
    setDraft((d) => {
      if (target === 'date') {
        const line = d.dateLine;
        return { ...d, dateLine: { ...line, x: clamp(line.x + dx), y: clamp(line.y + dy) } };
      }
      if (target.startsWith('text-')) {
        const index = Number(target.slice(5));
        return { ...d, texts: d.texts.map((t, i) => (i === index ? { ...t, x: clamp(t.x + dx), y: clamp(t.y + dy) } : t)) };
      }
      const slots = { ...d.slots };
      for (const key of SLOT_KEYS) {
        const s = slots[key];
        const isTarget = key === target;
        if (!isTarget && !(level && s.show)) continue;
        slots[key] = {
          ...s,
          x: isTarget ? clamp(s.x + dx) : s.x,
          hourY: clamp(s.hourY + dy),
          minuteY: clamp(s.minuteY + dy),
        };
      }
      return { ...d, slots };
    });
  };

  /** Spreads the times evenly across the poster or down it. */
  const arrange = (way: 'row' | 'column') => {
    const slots = { ...draft.slots };
    shown.forEach((key, i) => {
      const at = Math.round(((i + 0.5) * 1080) / shown.length);
      const hourY = way === 'row' ? 540 : Math.round(220 + ((i + 0.5) * 760) / shown.length);
      slots[key] = { ...slots[key], x: way === 'row' ? at : 540, hourY, minuteY: Math.min(1080, hourY + gap) };
    });
    const room = way === 'row' ? 1080 / shown.length : 760 / shown.length;
    patch(
      way === 'column'
        ? { slots, format: 'line', digitSize: Math.min(draft.digitSize, Math.round(room * 0.6)) }
        : { slots, digitSize: Math.min(draft.digitSize, Math.round(room * (draft.format === 'line' ? 0.36 : 0.56))) },
    );
  };

  const uploadFont = async (file: File) => {
    setBusy('Uploading…');
    setMessage(null);
    try {
      const { name } = await upload(file, 'application/octet-stream');
      if (!/\.(woff2?|ttf|otf)$/.test(name)) throw new Error('That is not a font file.');
      patch({ font: name });
      setMessage({ text: 'Font uploaded. Check the numbers on the poster, then publish.' });
    } catch (err) {
      fail(err);
    }
    setBusy(null);
  };

  const toCanvas = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - box.left) * POSTER_SIZE) / box.width, y: ((e.clientY - box.top) * POSTER_SIZE) / box.height };
  };
  const hit = (p: { x: number; y: number }): Target | null => {
    const near = (o: { x: number; y: number; size: number }, chars: number) =>
      Math.abs(p.y - o.y + o.size / 3) < o.size * 0.8 && Math.abs(p.x - o.x) < Math.max(40, o.size * chars * 0.3);
    const text = draft.texts.findIndex((t) => near(t, t.text.length));
    if (text >= 0) return `text-${text}`;
    if (draft.dateLine.show && near(draft.dateLine, 24)) return 'date';
    const size = draft.digitSize;
    const line = draft.format === 'line';
    return (
      shown.find((key) => {
        const s = draft.slots[key];
        return (
          Math.abs(p.x - s.x) < Math.max(40, size * (line ? 1.3 : 0.7)) &&
          p.y > s.hourY - size * 0.9 &&
          p.y < (line ? s.hourY : Math.max(s.hourY, s.minuteY)) + size * 0.2
        );
      }) ?? null
    );
  };
  /** The outline shown around whatever the mouse is over, in percent of the poster. */
  const outline = (target: Target) => {
    const box = (x: number, top: number, bottom: number, half: number) => ({
      left: `${(x - half) / 10.8}%`,
      top: `${top / 10.8}%`,
      width: `${half / 5.4}%`,
      height: `${(bottom - top) / 10.8}%`,
    });
    if (target === 'date' || target.startsWith('text-')) {
      const t = target === 'date' ? { ...draft.dateLine, chars: 24 } : draft.texts[Number(target.slice(5))];
      if (!t) return undefined;
      const chars = 'chars' in t ? t.chars : t.text.length;
      return box(t.x, t.y - t.size, t.y + t.size * 0.35, Math.max(40, t.size * chars * 0.3));
    }
    const s = draft.slots[target as SlotKey];
    const size = draft.digitSize;
    const line = draft.format === 'line';
    return box(s.x, s.hourY - size * 0.9, (line ? s.hourY : Math.max(s.hourY, s.minuteY)) + size * 0.2, Math.max(40, size * (line ? 1.3 : 0.7)));
  };
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = toCanvas(e);
    const target = hit(p);
    if (!target) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { target, ...p };
    setHover(target);
    e.currentTarget.style.cursor = 'grabbing';
    setMessage(null);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = toCanvas(e);
    const d = drag.current;
    if (!d) {
      const over = hit(p);
      e.currentTarget.style.cursor = over ? 'grab' : '';
      if (over !== hover) setHover(over);
      return;
    }
    const dx = Math.round(p.x - d.x);
    const dy = Math.round(p.y - d.y);
    if (!dx && !dy) return;
    drag.current = { target: d.target, x: d.x + dx, y: d.y + dy };
    moveTarget(d.target, dx, dy);
  };

  const setSlot = (key: SlotKey, change: Partial<PosterConfig['slots'][SlotKey]>) =>
    patch({ slots: { ...draft.slots, [key]: { ...draft.slots[key], ...change } } });
  const setTheme = (id: string, change: Partial<ThemeConfig>) =>
    patch({ themes: draft.themes.map((t) => (t.id === id ? { ...t, ...change } : t)) });

  const addTheme = () => {
    const id = `custom-${Date.now().toString(36)}`;
    patch({
      themes: [
        ...draft.themes,
        { id, name: 'New colour', hue: 30, saturation: 0.9, swatch: hslToHex(30, 0.7, 0.5), enabled: true },
      ],
    });
    setPreviewTheme(id);
  };

  const downloadCsv = () => {
    if (!year) return;
    const url = URL.createObjectURL(new Blob([toCsv(year.times)], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `prayer-times-${date.slice(0, 4)}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  if (!saved) {
    return (
      <p role={message ? 'alert' : 'status'} className="px-4 py-20 text-center text-sm text-fd-muted-foreground">
        {message?.text ?? 'Loading…'}
      </p>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-xl font-semibold">Poster admin</h1>
        <button type="button" className={button} onClick={signOut}>
          Sign out
        </button>
        <button type="button" className={button} disabled={!dirty || !!busy} onClick={() => patch(saved)}>
          Discard changes
        </button>
        <button
          type="button"
          onClick={publish}
          disabled={!dirty || !!busy || !hasStore}
          className="rounded-lg bg-fd-primary px-4 py-2 text-sm font-medium text-fd-primary-foreground disabled:opacity-40"
        >
          Publish
        </button>
      </div>
      <p
        role="status"
        className={`mt-3 min-h-5 text-sm ${message?.bad ? 'text-red-500' : 'text-fd-muted-foreground'}`}
      >
        {busy ??
          message?.text ??
          (!hasStore
            ? 'Storage is not connected on Vercel yet, so changes cannot be published.'
            : dirty
              ? 'You have changes that staff cannot see yet.'
              : 'Everything is published.')}
      </p>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3 self-start lg:sticky lg:top-20">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-fd-border bg-fd-card">
            <canvas
              ref={canvasRef}
              width={POSTER_SIZE}
              height={POSTER_SIZE}
              role="img"
              aria-label="Poster preview"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={(e) => {
                drag.current = null;
                e.currentTarget.style.cursor = 'grab';
              }}
              onPointerLeave={() => !drag.current && setHover(null)}
              onPointerCancel={() => (drag.current = null)}
              style={{ touchAction: tab === 'numbers' ? 'none' : undefined }}
              className={`h-full w-full ${drawError ? 'invisible' : ''}`}
            />
            {hover && !drawError && (
              <div aria-hidden className="pointer-events-none absolute rounded border-2 border-dashed border-white mix-blend-difference" style={outline(hover)} />
            )}
            {drawError && (
              <p role="alert" className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-fd-muted-foreground">
                {drawError}
              </p>
            )}
          </div>
          <p className="text-sm text-fd-muted-foreground">Drag any time with your mouse to move it.</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-fd-muted-foreground">Preview date</span>
            <input
              type="date"
              aria-label="Preview date"
              value={date}
              onChange={(e) => {
                if (!e.target.value) return;
                setDate(e.target.value);
                setPreviewTheme(null);
              }}
              className="rounded-lg border border-fd-border bg-transparent px-3 py-2"
            />
            <span className="ml-auto text-fd-muted-foreground">{theme.name}</span>
          </div>
        </div>

        <div>
          <div role="tablist" className="mb-5 flex flex-wrap gap-1 rounded-lg border border-fd-border p-1">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`flex-1 whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm ${
                  tab === id ? 'bg-fd-accent font-medium' : 'text-fd-muted-foreground hover:bg-fd-accent/50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'design' && (
            <>
              <Section title="New design background" hint="Upload a square PNG or JPG without the prayer times, 1080×1080 or larger. Then drag the times into place with your mouse.">
                <div className="flex flex-wrap gap-2">
                  <FileButton
                    label="Upload new background"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!!busy || !hasStore}
                    onFile={(f) => uploadPicture(f, 'artwork')}
                  />
                  <button
                    type="button"
                    className={button}
                    disabled={draft.artwork === null && draft.lettering === null}
                    onClick={() => {
                      const keep = { themes: draft.themes, mode: draft.mode, times: draft.times };
                      patch({ ...DEFAULT_CONFIG, ...keep });
                    }}
                  >
                    Use original design
                  </button>
                </div>
              </Section>
              {draft.artwork && (
                <Section title="Titles" hint="Only needed if your picture has no titles. Use a PNG with a transparent background.">
                  <div className="flex flex-wrap gap-2">
                    <FileButton
                      label="Upload titles"
                      accept="image/png,image/webp"
                      disabled={!!busy || !hasStore}
                      onFile={(f) => uploadPicture(f, 'lettering')}
                    />
                    <button type="button" className={button} onClick={() => patch({ lettering: null })}>
                      Use original titles
                    </button>
                    <button type="button" className={button} onClick={() => patch({ lettering: 'none' })}>
                      No titles
                    </button>
                  </div>
                </Section>
              )}
              <Section title="Where colours apply">
                <div className="space-y-2 text-sm">
                  {(
                    [
                      ['frame', 'Stone arches only (original design)'],
                      ['all', 'The whole picture'],
                      ['none', 'Keep my picture’s own colours'],
                    ] as const
                  ).map(([id, label]) => (
                    <label key={id} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="area"
                        className="accent-emerald-500"
                        checked={draft.colourArea === id}
                        onChange={() => patch({ colourArea: id })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </Section>
              <Section title="Go back">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={!previous}
                    onClick={() => {
                      if (!previous) return;
                      patch(previous);
                      setMessage({ text: 'This is the version before your last publish. Publish to bring it back.' });
                    }}
                  >
                    Load previous version
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      patch({ ...DEFAULT_CONFIG, times: draft.times });
                      setMessage({ text: 'Everything is back to the original look. Your prayer times are kept. Publish to apply.' });
                    }}
                  >
                    Reset everything
                  </button>
                </div>
              </Section>
            </>
          )}

          {tab === 'numbers' && (
            <>
              <Section title="Position" hint="Drag each time on the poster, or type where its centre goes. The poster is 1080 wide and 1080 tall.">
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} onClick={() => arrange('row')}>
                    Arrange in a row
                  </button>
                  <button type="button" className={button} onClick={() => arrange('column')}>
                    Arrange in a column
                  </button>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-emerald-500" checked={level} onChange={(e) => setLevel(e.target.checked)} />
                  Move all of them up and down together
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-emerald-500"
                    checked={draft.slots.sunrise.show}
                    onChange={(e) => setSlot('sunrise', { show: e.target.checked })}
                  />
                  Show sunrise too
                </label>
                <div className="space-y-2">
                  {shown.map((k) => (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <span className="w-16 text-fd-muted-foreground">{SLOT_LABELS[k]}</span>
                      {(['x', 'hourY'] as const).map((axis) => (
                        <label key={axis} className="flex flex-1 items-center gap-2 text-fd-muted-foreground">
                          {axis === 'x' ? 'Across' : 'Down'}
                          <input
                            type="number"
                            min={20}
                            max={1080}
                            aria-label={`${SLOT_LABELS[k]} ${axis === 'x' ? 'across' : 'down'}`}
                            value={draft.slots[k][axis]}
                            onChange={(e) => {
                              const v = Math.round(Math.min(1080, Math.max(0, Number(e.target.value) || 0)));
                              setSlot(
                                k,
                                axis === 'x'
                                  ? { x: v }
                                  : { hourY: v, minuteY: Math.min(1080, v + draft.slots[k].minuteY - draft.slots[k].hourY) },
                              );
                            }}
                            className="w-full min-w-0 rounded-lg border border-fd-border bg-transparent px-2 py-1 text-fd-foreground tabular-nums"
                          />
                        </label>
                      ))}
                    </div>
                  ))}
                </div>
              </Section>
              <Section title="Style">
                <div className="space-y-2 text-sm">
                  {(
                    [
                      ['stacked', 'Hour above minutes'],
                      ['line', 'On one line, like 04:49'],
                    ] as const
                  ).map(([id, label]) => (
                    <label key={id} className="flex items-center gap-2">
                      <input type="radio" name="format" className="accent-emerald-500" checked={draft.format === id} onChange={() => patch({ format: id })} />
                      {label}
                    </label>
                  ))}
                  {draft.format === 'line' && (
                    <label className="flex items-center gap-2">
                      <input type="checkbox" className="accent-emerald-500" checked={draft.ampm} onChange={(e) => patch({ ampm: e.target.checked })} />
                      Add am and pm
                    </label>
                  )}
                </div>
                <Slider label="Size" min={20} max={200} step={1} value={draft.digitSize} onChange={(v) => patch({ digitSize: v })} />
                {draft.format === 'stacked' && (
                  <Slider
                    label="Gap between hour and minutes"
                    min={20}
                    max={220}
                    step={1}
                    value={gap}
                    onChange={(v) =>
                      patch({
                        slots: Object.fromEntries(
                          SLOT_KEYS.map((k) => [k, { ...draft.slots[k], minuteY: Math.min(1080, draft.slots[k].hourY + v) }]),
                        ) as PosterConfig['slots'],
                      })
                    }
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Font"
                    value={draft.font}
                    onChange={(e) => patch({ font: e.target.value })}
                    className="rounded-lg border border-fd-border bg-fd-background px-3 py-2 text-sm"
                  >
                    {POSTER_FONTS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                    {!POSTER_FONTS.some((f) => f.id === draft.font) && <option value={draft.font}>Your font</option>}
                  </select>
                  <FileButton label="Upload a font" accept=".woff2,.woff,.ttf,.otf" disabled={!!busy || !hasStore} onFile={uploadFont} />
                </div>
              </Section>
              <Section title="Prayer names" hint="Turn on if your design does not have the names.">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-emerald-500"
                    checked={draft.names.show}
                    onChange={(e) => patch({ names: { ...draft.names, show: e.target.checked } })}
                  />
                  Show names above the times
                </label>
                {draft.names.show && (
                  <>
                    <Slider label="Name size" min={14} max={100} step={1} value={draft.names.size} onChange={(v) => patch({ names: { ...draft.names, size: v } })} />
                    <Slider label="Distance from the time" min={0} max={200} step={1} value={draft.names.gap} onChange={(v) => patch({ names: { ...draft.names, gap: v } })} />
                    <label className="flex items-center gap-3 text-sm text-fd-muted-foreground">
                      Name colour
                      <input
                        type="color"
                        value={draft.names.color}
                        onChange={(e) => patch({ names: { ...draft.names, color: e.target.value } })}
                        className="h-9 w-14 cursor-pointer rounded border border-fd-border bg-transparent"
                      />
                    </label>
                  </>
                )}
              </Section>
              <Section title="Your own text" hint="Drag it on the poster to move it.">
                <ul className="space-y-3">
                  {draft.texts.map((t, i) => {
                    const set = (change: Partial<typeof t>) => patch({ texts: draft.texts.map((o, j) => (j === i ? { ...o, ...change } : o)) });
                    return (
                      <li key={i} className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Text colour"
                            value={t.color}
                            onChange={(e) => set({ color: e.target.value })}
                            className="h-9 w-10 shrink-0 cursor-pointer rounded border border-fd-border bg-transparent"
                          />
                          <input
                            aria-label="Text"
                            value={t.text}
                            maxLength={80}
                            onChange={(e) => set({ text: e.target.value })}
                            className="min-w-0 flex-1 rounded-lg border border-fd-border bg-transparent px-2 py-1.5 text-sm"
                          />
                          <button
                            type="button"
                            aria-label="Delete text"
                            className={`${button} px-2 py-2`}
                            onClick={() => patch({ texts: draft.texts.filter((_, j) => j !== i) })}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <Slider label="Text size" min={14} max={160} step={1} value={t.size} onChange={(v) => set({ size: v })} />
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  className={button}
                  disabled={draft.texts.length >= 8}
                  onClick={() => patch({ texts: [...draft.texts, { text: 'New text', x: 540, y: 180, size: 44, color: '#ffffff' }] })}
                >
                  Add text
                </button>
              </Section>
              <Section title="Number colours">
                <div className="grid grid-cols-3 gap-2 text-center text-xs text-fd-muted-foreground">
                  {shown.map((k) => (
                    <label key={k} className="space-y-1">
                      <input
                        type="color"
                        value={draft.slots[k].color}
                        onChange={(e) => setSlot(k, { color: e.target.value })}
                        className="h-9 w-full cursor-pointer rounded border border-fd-border bg-transparent"
                      />
                      <span className="block">{SLOT_LABELS[k]}</span>
                    </label>
                  ))}
                </div>
              </Section>
              <Section title="Make them easier to read">
                <Slider label="Shadow" min={0} max={1} step={0.05} value={draft.shadow} onChange={(v) => patch({ shadow: v })} />
                {draft.artwork === null && (
                  <Slider label="Darker sky behind" min={0} max={2} step={0.05} value={draft.skyShade} onChange={(v) => patch({ skyShade: v })} />
                )}
              </Section>
              <Section title="Date on the poster">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="accent-emerald-500"
                    checked={draft.dateLine.show}
                    onChange={(e) => patch({ dateLine: { ...draft.dateLine, show: e.target.checked } })}
                  />
                  Show the date
                </label>
                {draft.dateLine.show && (
                  <>
                    <Slider
                      label="Date size"
                      min={14}
                      max={60}
                      step={1}
                      value={draft.dateLine.size}
                      onChange={(v) => patch({ dateLine: { ...draft.dateLine, size: v } })}
                    />
                    <label className="flex items-center gap-3 text-sm text-fd-muted-foreground">
                      Date colour
                      <input
                        type="color"
                        value={draft.dateLine.color}
                        onChange={(e) => patch({ dateLine: { ...draft.dateLine, color: e.target.value } })}
                        className="h-9 w-14 cursor-pointer rounded border border-fd-border bg-transparent"
                      />
                    </label>
                  </>
                )}
              </Section>
            </>
          )}

          {tab === 'colours' && (
            <>
              <Section title="How colours change each day">
                <div className="flex gap-4 text-sm">
                  {(
                    [
                      ['sequence', 'In order'],
                      ['random', 'Random'],
                    ] as const
                  ).map(([id, label]) => (
                    <label key={id} className="flex items-center gap-2">
                      <input type="radio" name="mode" className="accent-emerald-500" checked={draft.mode === id} onChange={() => patch({ mode: id })} />
                      {label}
                    </label>
                  ))}
                </div>
              </Section>
              <Section title="Colours" hint="Tick the ones to use. Press Show to see one on the poster.">
                <ul className="space-y-2">
                  {draft.themes.map((t) => (
                    <li key={t.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        aria-label={`Use ${t.name}`}
                        className="accent-emerald-500"
                        checked={t.enabled}
                        disabled={t.enabled && enabled.length === 1}
                        onChange={(e) => setTheme(t.id, { enabled: e.target.checked })}
                      />
                      {t.hue === null ? (
                        <span className="h-8 w-10 shrink-0 rounded border border-fd-border" style={{ backgroundColor: t.swatch }} />
                      ) : (
                        <input
                          type="color"
                          aria-label={`${t.name} colour`}
                          value={t.swatch}
                          onChange={(e) => {
                            setTheme(t.id, { swatch: e.target.value, ...hexToTheme(e.target.value) });
                            setPreviewTheme(t.id);
                          }}
                          className="h-8 w-10 shrink-0 cursor-pointer rounded border border-fd-border bg-transparent"
                        />
                      )}
                      <input
                        aria-label="Colour name"
                        value={t.name}
                        maxLength={30}
                        onChange={(e) => setTheme(t.id, { name: e.target.value })}
                        className="min-w-0 flex-1 rounded-lg border border-fd-border bg-transparent px-2 py-1.5 text-sm"
                      />
                      <button type="button" className={`${button} px-2 py-1.5`} onClick={() => setPreviewTheme(t.id)}>
                        Show
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${t.name}`}
                        className={`${button} px-2 py-2`}
                        disabled={t.enabled && enabled.length === 1}
                        onClick={() => patch({ themes: draft.themes.filter((o) => o.id !== t.id) })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
                <button type="button" className={button} disabled={draft.themes.length >= 24} onClick={addTheme}>
                  Add a colour
                </button>
              </Section>
              <Section title="Islamic patterns" hint="The ticked patterns take turns, one each day.">
                <div className="space-y-2 text-sm">
                  {POSTER_PATTERNS.slice(1).map((p) => (
                    <label key={p.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="accent-emerald-500"
                        checked={draft.patterns.includes(p.id)}
                        onChange={(e) =>
                          patch({
                            patterns: POSTER_PATTERNS.slice(1)
                              .map((o) => o.id as string)
                              .filter((id) => (id === p.id ? e.target.checked : draft.patterns.includes(id))),
                          })
                        }
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
                <Slider label="Pattern strength" min={0} max={2} step={0.05} value={draft.patternStrength} onChange={(v) => patch({ patternStrength: v })} />
              </Section>
            </>
          )}

          {tab === 'times' && (
            <>
              <Section
                title="Add a new year"
                hint="Upload a CSV file with these columns: date, fajr, sunrise, dhuhr, asr, maghrib, isha. Write dates as 2027-01-31."
              >
                <div className="flex flex-wrap gap-2">
                  <FileButton label="Upload timetable (CSV)" accept=".csv,.txt,text/csv,text/plain" disabled={!!busy || !hasStore} onFile={uploadTimes} />
                  <button type="button" className={button} disabled={!year || !Object.keys(year.times).length} onClick={downloadCsv}>
                    Download {date.slice(0, 4)} as an example
                  </button>
                </div>
              </Section>
              <Section title={`Times on ${date}`} hint="Change the preview date to check other days.">
                {dayTimes ? (
                  <table className="w-full text-sm">
                    <tbody>
                      {Object.entries(dayTimes).map(([k, v]) => (
                        <tr key={k} className="border-b border-fd-border last:border-0">
                          <th scope="row" className="py-1.5 text-left font-normal capitalize text-fd-muted-foreground">
                            {k}
                          </th>
                          <td className="text-right tabular-nums">{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-sm text-fd-muted-foreground">No times saved for this date.</p>
                )}
              </Section>
              {Object.keys(draft.times).length > 0 && (
                <Section title="Uploaded years">
                  <ul className="space-y-2">
                    {Object.keys(draft.times)
                      .sort()
                      .map((y) => (
                        <li key={y} className="flex items-center justify-between text-sm">
                          {y}
                          <button
                            type="button"
                            className={button}
                            onClick={() => patch({ times: Object.fromEntries(Object.entries(draft.times).filter(([k]) => k !== y)) })}
                          >
                            Remove
                          </button>
                        </li>
                      ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
