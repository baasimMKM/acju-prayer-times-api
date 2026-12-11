'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Palette,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { CutOut } from '@/components/admin/CutOut';
import { MiniPaint } from '@/components/admin/MiniPaint';
import { PushPanel } from '@/components/admin/PushPanel';
import { CopyCaption } from '@/components/poster/CopyCaption';
import { buildCaption, CAPTION_WORDS, DEFAULT_CAPTION, hijriDate } from '@/lib/poster-caption';
import { moved, PosterCanvas } from '@/components/admin/PosterCanvas';
import {
  assetNames,
  layerBox,
  loadPosterAssets,
  patternForDate,
  POSTER_SIZE,
  themeForDate,
  type Box,
  type PosterAssets,
  type PosterOptions,
} from '@/lib/poster';
import {
  BLENDS,
  DEFAULT_CONFIG,
  imageLayer,
  normalizeConfig,
  patternLayer,
  POSTER_FONTS,
  SLOT_LABELS,
  timesUrl,
  typeLayer,
  type Blend,
  type ImageLayer,
  type Layer,
  type PosterConfig,
  type ThemeConfig,
  type TypeLayer,
} from '@/lib/poster-config';
import { loadWork, setAside, type SavedWork } from '@/lib/draft-store';
import type { PsdDesign } from '@/lib/psd-import';
import { POSTER_PATTERNS } from '@/lib/poster-themes';
import { daysInYear, parseTimetable, toCsv, type YearTimes } from '@/lib/poster-times';
import { getColomboNow } from '@/lib/prayer-times';

type Tab = 'layers' | 'colours' | 'times' | 'caption';
const TABS: ReadonlyArray<[Tab, string]> = [
  ['layers', 'Layers'],
  ['colours', 'Colours'],
  ['times', 'Prayer times'],
  ['caption', 'Caption'],
];
const DRAFT_KEY = 'salahsl.posterDraft';
const button =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-fd-border px-3 py-2 text-sm transition-colors hover:bg-fd-accent disabled:cursor-default disabled:opacity-40';
const iconButton = 'inline-flex h-8 w-8 items-center justify-center rounded-md border border-fd-border hover:bg-fd-accent disabled:opacity-35';
const field = 'w-full min-w-0 rounded-lg border border-fd-border bg-transparent px-2 py-1.5 text-sm';
const swatch = 'h-9 w-12 shrink-0 cursor-pointer rounded border border-fd-border bg-transparent';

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

function Slider(props: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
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

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" className="accent-emerald-500" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

function NumberBox({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-fd-muted-foreground">
      {label}
      <input
        type="number"
        value={Math.round(value)}
        onChange={(e) => Number.isFinite(e.target.valueAsNumber) && onChange(e.target.valueAsNumber)}
        className={`${field} text-fd-foreground tabular-nums`}
      />
    </label>
  );
}

function FileButton(props: { label: string; accept: string; multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <label className={`${button} focus-within:ring-2 ${props.disabled ? 'pointer-events-none opacity-40' : ''}`}>
      {props.label}
      <input
        type="file"
        accept={props.accept}
        multiple={props.multiple}
        disabled={props.disabled}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length) props.onFiles(files);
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
  return {
    hue: Math.round(hue * 60),
    saturation: max === 0 ? 0 : Math.round((c / max) * 110) / 100,
  };
}

async function readError(res: Response) {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? 'Something went wrong. Try again.';
}

const newId = (kind: string) => `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Encodes a picture small enough to upload, keeping see-through parts. */
async function encodePicture(canvas: HTMLCanvasElement): Promise<Blob> {
  const encode = (type: string, quality?: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode('image/png');
  for (const q of [0.95, 0.88, 0.8]) if (blob && blob.size > 3_800_000) blob = await encode('image/webp', q);
  if (!blob) throw new Error('That picture could not be prepared. Try a PNG or JPG.');
  return blob;
}

async function loadPicture(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name} is not a picture this browser can read. Use a PNG or JPG.`);
  });
  // Twice the poster size is plenty, even for a layer that is enlarged later.
  const k = Math.min(1, (POSTER_SIZE * 2) / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * k));
  canvas.height = Math.max(1, Math.round(bitmap.height * k));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot read the picture.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const isType = (l: Layer): l is TypeLayer => l.type === 'text' || l.type === 'time' || l.type === 'date';

export function AdminStudio() {
  const [saved, setSaved] = useState<PosterConfig | null>(null);
  const [draft, setDraft] = useState<PosterConfig>(DEFAULT_CONFIG);
  const [previous, setPrevious] = useState<PosterConfig | null>(null);
  const [hasStore, setHasStore] = useState(true);
  const [assets, setAssets] = useState<PosterAssets | null>(null);
  const [year, setYear] = useState<{ key: string; times: YearTimes } | null>(null);
  const [tab, setTab] = useState<Tab>('layers');
  const [date, setDate] = useState('');
  const [previewTheme, setPreviewTheme] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [alignTo, setAlignTo] = useState<'poster' | 'each'>('poster');
  const [editor, setEditor] = useState<{ start: SavedWork } | null>(null);
  const [kept, setKept] = useState<{ last?: SavedWork; before?: SavedWork }>({});
  const [from, setFrom] = useState<'last' | 'before' | 'poster' | 'blank' | null>(null);
  const [cutting, setCutting] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    bad?: boolean;
  } | null>(null);
  const past = useRef<PosterConfig[]>([]);
  const future = useRef<PosterConfig[]>([]);
  const lastEdit = useRef({ key: '', at: 0 });
  const dragRow = useRef<string | null>(null);

  const dirty = useMemo(() => saved !== null && JSON.stringify(saved) !== JSON.stringify(draft), [saved, draft]);

  /** Every edit goes through here. Edits with the same key in quick succession undo together. */
  const edit = useCallback((change: (d: PosterConfig) => PosterConfig, key = '', fresh = false) => {
    setMessage(null);
    setDraft((d) => {
      const now = Date.now();
      const joins = !fresh && key !== '' && lastEdit.current.key === key && now - lastEdit.current.at < 900;
      if (!joins) {
        // Strict mode runs this twice; the same state is only remembered once.
        if (past.current[past.current.length - 1] !== d) past.current.push(d);
        if (past.current.length > 60) past.current.shift();
        future.current = [];
      }
      lastEdit.current = { key, at: now };
      return change(d);
    });
  }, []);
  const patch = (change: Partial<PosterConfig>, key = '') => edit((d) => ({ ...d, ...change }), key);
  const setLayers = useCallback(
    (change: (l: Layer[]) => Layer[], key = '', fresh = false) => edit((d) => ({ ...d, layers: change(d.layers) }), key, fresh),
    [edit],
  );
  const setLayer = (ids: readonly string[], change: Partial<ImageLayer> | Partial<TypeLayer> | Partial<Layer>, key = '') =>
    setLayers((ls) => ls.map((l) => (ids.includes(l.id) ? ({ ...l, ...change } as Layer) : l)), key && `${key}:${ids.join()}`);

  const undo = useCallback(() => {
    const before = past.current.pop();
    if (!before) return;
    lastEdit.current = { key: '', at: 0 };
    setDraft((d) => {
      if (future.current[future.current.length - 1] !== d) future.current.push(d);
      return before;
    });
  }, []);
  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    lastEdit.current = { key: '', at: 0 };
    setDraft((d) => {
      if (past.current[past.current.length - 1] !== d) past.current.push(d);
      return next;
    });
  }, []);

  const fail = (err: unknown) =>
    setMessage({
      text: err instanceof Error && !(err instanceof TypeError) ? err.message : 'Could not connect. Try again.',
      bad: true,
    });

  useEffect(() => {
    setDate(getColomboNow().dateStr);
    fetch('/api/admin/config', { cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 401) return window.location.reload();
        if (!res.ok) throw new Error(await readError(res));
        const body = (await res.json()) as {
          config: unknown;
          previous: unknown;
          storeReady: boolean;
        };
        const config = normalizeConfig(body.config);
        setSaved(config);
        setPrevious(body.previous ? normalizeConfig(body.previous) : null);
        setHasStore(body.storeReady);
        let start = config;
        try {
          const kept = window.localStorage.getItem(DRAFT_KEY);
          if (kept) {
            start = normalizeConfig(JSON.parse(kept));
            if (JSON.stringify(start) !== JSON.stringify(config))
              setMessage({
                text: 'Your unpublished changes from last time were restored.',
              });
          }
        } catch {}
        setDraft(start);
      })
      .catch(fail);
  }, []);

  // Autosave in this browser, so a closed tab or a crash loses nothing.
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => {
      try {
        if (dirty) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        else window.localStorage.removeItem(DRAFT_KEY);
      } catch {}
    }, 400);
    return () => window.clearTimeout(timer);
  }, [saved, dirty, draft]);

  const needed = JSON.stringify(assetNames(draft.layers));
  const layersRef = useRef(draft.layers);
  layersRef.current = draft.layers;
  useEffect(() => {
    let live = true;
    loadPosterAssets(layersRef.current)
      .then((a) => live && setAssets(a))
      .catch(
        () =>
          live &&
          setMessage({
            text: 'A picture or font could not be loaded.',
            bad: true,
          }),
      );
    return () => {
      live = false;
    };
  }, [needed]);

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
  const theme = draft.themes.find((t) => t.id === previewTheme) ?? (date && enabled.length ? themeForDate(date, draft.mode, enabled) : draft.themes[0]);
  const dayTimes = year && year.key === yearUrl ? year.times[date] : undefined;
  const options = useMemo<PosterOptions | null>(
    () =>
      dayTimes
        ? {
            date,
            times: dayTimes,
            theme,
            pattern: patternForDate(date, draft.patterns),
            config: draft,
          }
        : null,
    [date, dayTimes, theme, draft],
  );
  const neededNames = assetNames(draft.layers);
  const assetsReady = Boolean(assets) && neededNames.images.every((n) => assets?.images.has(n)) && neededNames.fonts.every((n) => assets?.fonts.has(n));
  const waiting = !assets || !year || year.key !== yearUrl;

  const chosen = draft.layers.filter((l) => selected.includes(l.id));
  const one = chosen.length === 1 ? chosen[0] : null;
  const types = chosen.filter(isType);
  const allTypes = chosen.length > 0 && types.length === chosen.length;
  const unplaced = draft.layers.filter((l) => l.type === 'time' && l.prayer !== 'sunrise' && !l.visible) as TypeLayer[];

  const removeLayers = useCallback(
    (ids: readonly string[]) => {
      // Prayer times can be hidden but not deleted.
      setLayers((ls) => ls.filter((l) => !ids.includes(l.id) || l.type === 'time' || l.locked));
      setSelected([]);
    },
    [setLayers],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (
        cutting ||
        editor ||
        (t instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'color', 'file'].includes(t.type)) ||
        t instanceof HTMLSelectElement ||
        t instanceof HTMLTextAreaElement ||
        t.isContentEditable
      )
        return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (mod && key === 'z') {
        e.preventDefault();
        (e.shiftKey ? redo : undo)();
      } else if (mod && key === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') setSelected([]);
      else if (!selected.length) return;
      else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeLayers(selected);
      } else if (e.key.startsWith('Arrow') && !(t instanceof HTMLInputElement)) {
        e.preventDefault();
        const n = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0;
        const dy = e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0;
        setLayers((ls) => ls.map((l) => (selected.includes(l.id) && !l.locked ? moved(l, dx, dy) : l)), `nudge:${selected.join()}`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, cutting, editor, undo, redo, removeLayers, setLayers]);

  const upload = useCallback(async (body: Blob | string, type: string) => {
    const res = await fetch('/api/admin/upload', {
      method: 'POST',
      headers: { 'Content-Type': type },
      body,
    });
    if (res.status === 401) throw new Error('You were signed out. Reload the page and sign in again. Your changes are kept.');
    if (!res.ok) throw new Error(await readError(res));
    return (await res.json()) as { name: string; year?: string };
  }, []);
  const uploadCanvas = async (canvas: HTMLCanvasElement) => {
    const blob = await encodePicture(canvas);
    return (await upload(blob, blob.type)).name;
  };
  const work = async (label: string, job: () => Promise<void>) => {
    setBusy(label);
    setMessage(null);
    try {
      await job();
    } catch (err) {
      fail(err);
    }
    setBusy(null);
  };

  /** Puts new art below the writing, so times are never covered. */
  const insertArt = (ls: Layer[], add: Layer[]) => {
    const at = ls.findIndex(isType);
    return at < 0 ? [...ls, ...add] : [...ls.slice(0, at), ...add, ...ls.slice(at)];
  };
  /**
   * Replaces all art, keeping the prayer times and the date. A layer that comes back under the same name
   * keeps its daily colour setting, and patterns drawn inside it stay with it.
   */
  const replaceArt = (add: ImageLayer[]) => {
    setLayers((ls) => {
      const used = new Set<string>();
      const art = add.map((l) => {
        const old = ls.find((o): o is ImageLayer => o.type === 'image' && o.name === l.name && !used.has(o.id));
        if (!old) return l;
        used.add(old.id);
        return {
          ...l,
          id: old.id,
          daily: old.daily,
          tint: old.tint,
          locked: l.locked || old.locked,
        };
      });
      const withPatterns = art.flatMap((l): Layer[] => [l, ...ls.filter((o) => o.type === 'pattern' && o.clip === l.id)]);
      return [...withPatterns, ...ls.filter((l) => l.type === 'time' || l.type === 'date')];
    });
    setSelected([]);
    setTab('layers');
  };

  const newBackground = (file: File) =>
    work('Uploading…', async () => {
      const canvas = await loadPicture(file);
      const k = POSTER_SIZE / Math.min(canvas.width, canvas.height);
      const [w, h] = [Math.round(canvas.width * k), Math.round(canvas.height * k)];
      const name = await uploadCanvas(canvas);
      replaceArt([
        imageLayer(newId('img'), 'Background', name, {
          locked: true,
          w,
          h,
          x: Math.round((POSTER_SIZE - w) / 2),
          y: Math.round((POSTER_SIZE - h) / 2),
        }),
      ]);
      setMessage({
        text: 'New background added. Drag each time into place, then publish.',
      });
    });

  const addPictures = (files: File[]) =>
    work('Uploading…', async () => {
      const add: ImageLayer[] = [];
      for (const file of files.slice(0, 12)) {
        const canvas = await loadPicture(file);
        // A picture the shape of the poster fills it, so see-through layers from one design line up.
        const square = Math.abs(canvas.width - canvas.height) < 3;
        const k = square ? POSTER_SIZE / canvas.width : Math.min(1, 700 / Math.max(canvas.width, canvas.height));
        const [w, h] = [Math.round(canvas.width * k), Math.round(canvas.height * k)];
        const name = await uploadCanvas(canvas);
        add.push(
          imageLayer(newId('img'), file.name.replace(/\.[^.]+$/, '').slice(0, 60) || 'Picture', name, {
            w,
            h,
            x: Math.round((POSTER_SIZE - w) / 2),
            y: Math.round((POSTER_SIZE - h) / 2),
          }),
        );
      }
      setLayers((ls) => insertArt(ls, add));
      setSelected(add.map((l) => l.id));
    });

  const openPsd = (file: File) =>
    work('Opening the PSD…', async () => {
      const { readPsdLayers } = await import('@/lib/psd-import');
      await addDesign(await readPsdLayers(file));
    });
  const useDesign = (design: PsdDesign) => work('Adding your design…', () => addDesign(design));
  /** Uploads each layer of a design and puts them in place of the current pictures. */
  const addDesign = async ({ finished, layers }: PsdDesign) => {
    if (!layers.length) throw new Error('That design has no picture layers.');
    if (layers.length > 40) throw new Error(`That design has ${layers.length} layers. Merge some so there are 40 or fewer.`);
    const add: ImageLayer[] = [];
    for (const [i, l] of layers.entries()) {
      setBusy(`Adding layer ${i + 1} of ${layers.length}…`);
      const name = await uploadCanvas(l.canvas);
      const { x, y, w, h, opacity, visible, blend } = l;
      const covers = x <= 1 && y <= 1 && x + w >= 1079 && y + h >= 1079;
      add.push(
        imageLayer(newId('img'), l.name.slice(0, 60), name, {
          x,
          y,
          w,
          h,
          opacity,
          visible,
          blend,
          locked: finished || covers,
        }),
      );
    }
    setBusy('Loading the new design…');
    await loadPosterAssets(add);
    replaceArt(add);
    setMessage({
      text: finished
        ? 'Design added with all its effects. Click the palette on each layer that should change colour daily.'
        : `${add.length} layers added. Click the palette on each one that should change colour daily.`,
    });
  };

  const saveCut = (part: Blob) =>
    work('Saving…', async () => {
      const source = draft.layers.find((l) => l.id === cutting);
      if (source?.type !== 'image') return;
      const { name } = await upload(part, 'image/png');
      const layer: ImageLayer = {
        ...source,
        id: newId('img'),
        name: `Part of ${source.name}`.slice(0, 60),
        file: name,
        daily: true,
        tint: 0.4,
        locked: true,
      };
      setLayers((ls) => ls.flatMap((l) => (l.id === source.id ? [l, layer] : [l])));
      setSelected([layer.id]);
      setPreviewTheme(enabled.find((t) => t.hue !== null)?.id ?? null);
      setCutting(null);
      setMessage({ text: 'New layer made. It changes colour each day.' });
    });
  const closeCut = useCallback(() => setCutting(null), []);

  const uploadFont = (file: File) =>
    work('Uploading…', async () => {
      const { name } = await upload(file, 'application/octet-stream');
      if (!/\.(woff2?|ttf|otf)$/.test(name)) throw new Error('That is not a font file.');
      setLayer(
        types.map((l) => l.id),
        { font: name },
      );
    });

  const uploadTimes = (file: File) =>
    work('Checking the timetable…', async () => {
      const { year: y, times } = parseTimetable(await file.text());
      const count = Object.keys(times).length;
      const { name } = await upload(JSON.stringify(times), 'application/json');
      edit((d) => ({ ...d, times: { ...d.times, [y]: name } }));
      setDate(Object.keys(times).sort()[0]);
      const short = daysInYear(Number(y)) - count;
      setMessage({
        text: `${y} timetable ready: ${count} days${short > 0 ? `, ${short} days missing` : ', complete'}. Check the preview, then publish.`,
        bad: short > 0,
      });
    });

  const publish = () =>
    work('Publishing…', async () => {
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (res.status === 401) throw new Error('You were signed out. Reload the page and sign in again. Your changes are kept.');
      if (!res.ok) throw new Error(await readError(res));
      const body = (await res.json()) as { config: unknown; previous: unknown };
      const config = normalizeConfig(body.config);
      setSaved(config);
      setDraft(config);
      setPrevious(normalizeConfig(body.previous));
      setMessage({ text: 'Published. Staff will see it within a minute.' });
    });

  useEffect(() => {
    if (editor) return;
    Promise.all([loadWork('editor'), loadWork('editor-before')]).then(([last, before]) => setKept({ last, before }));
  }, [editor]);
  const source = from && (from === 'poster' || from === 'blank' || kept[from]) ? from : kept.last ? 'last' : 'poster';
  const openEditor = () =>
    work('Opening…', async () => {
      let start: SavedWork;
      if (source === 'last' || source === 'before') {
        const work = kept[source];
        if (!work) return;
        start = work;
      } else {
        if (!assets || !options) throw new Error('Wait for the poster preview to appear, then try again.');
        const { posterToMiniPaint } = await import('@/lib/minipaint-bridge');
        const json = await posterToMiniPaint(assets, options, source === 'blank');
        start = {
          name: 'design.json',
          file: new Blob([json], { type: 'application/json' }),
          at: Date.now(),
        };
      }
      if (source !== 'last') await setAside();
      setFrom(null);
      setEditor({ start });
    });
  const editPsd = (file: File) =>
    work('Opening the PSD…', async () => {
      const [{ readPsdLayers }, { psdToMiniPaint }] = await Promise.all([import('@/lib/psd-import'), import('@/lib/minipaint-bridge')]);
      const json = psdToMiniPaint(await readPsdLayers(file), assets, options);
      await setAside();
      setFrom(null);
      setEditor({ start: { name: 'design.json', file: new Blob([json], { type: 'application/json' }), at: Date.now() } });
    });
  const closeEditor = useCallback(() => setEditor(null), []);

  const signOut = async () => {
    await fetch('/api/admin/login', { method: 'DELETE' }).catch(() => undefined);
    window.location.reload();
  };

  // ---- Alignment

  const boxOf = (l: Layer): Box | null => (assets && options ? layerBox(l, assets, options.date, options.times) : null);
  type Edge = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';
  const align = (edge: Edge) => {
    const free = chosen.filter((l) => !l.locked && l.type !== 'pattern');
    const list = free.map((l) => [l, boxOf(l)] as const).filter((p): p is readonly [Layer, Box] => p[1] !== null);
    if (!list.length) return;
    let area: Box = { x: 0, y: 0, w: POSTER_SIZE, h: POSTER_SIZE };
    if (alignTo === 'each' && list.length > 1) {
      const x = Math.min(...list.map(([, b]) => b.x));
      const y = Math.min(...list.map(([, b]) => b.y));
      area = {
        x,
        y,
        w: Math.max(...list.map(([, b]) => b.x + b.w)) - x,
        h: Math.max(...list.map(([, b]) => b.y + b.h)) - y,
      };
    }
    const shift = new Map(
      list.map(([l, b]) => [
        l.id,
        {
          dx: edge === 'left' ? area.x - b.x : edge === 'right' ? area.x + area.w - b.x - b.w : edge === 'centre' ? area.x + area.w / 2 - b.x - b.w / 2 : 0,
          dy: edge === 'top' ? area.y - b.y : edge === 'bottom' ? area.y + area.h - b.y - b.h : edge === 'middle' ? area.y + area.h / 2 - b.y - b.h / 2 : 0,
        },
      ]),
    );
    setLayers((ls) =>
      ls.map((l) => {
        const s = shift.get(l.id);
        return s ? moved(l, s.dx, s.dy) : l;
      }),
    );
  };
  const distribute = (axis: 'x' | 'y') => {
    const size = axis === 'x' ? 'w' : 'h';
    const list = chosen
      .filter((l) => !l.locked && l.type !== 'pattern')
      .map((l) => [l, boxOf(l)] as const)
      .filter((p): p is readonly [Layer, Box] => p[1] !== null)
      .sort((a, b) => a[1][axis] + a[1][size] / 2 - b[1][axis] - b[1][size] / 2);
    if (list.length < 3) return;
    const mid = (b: Box) => b[axis] + b[size] / 2;
    const first = mid(list[0][1]);
    const step = (mid(list[list.length - 1][1]) - first) / (list.length - 1);
    const shift = new Map(list.map(([l, b], i) => [l.id, first + step * i - mid(b)]));
    setLayers((ls) =>
      ls.map((l) => {
        const s = shift.get(l.id);
        return s === undefined ? l : axis === 'x' ? moved(l, s, 0) : moved(l, 0, s);
      }),
    );
  };

  const reorder = (id: string, to: number) =>
    setLayers((ls) => {
      const from = ls.findIndex((l) => l.id === id);
      const next = [...ls];
      const [l] = next.splice(from, 1);
      next.splice(Math.max(0, Math.min(next.length, to)), 0, l);
      return next;
    });
  const duplicate = (l: Layer) => {
    const copy = {
      ...moved(l, 30, 30),
      id: newId(l.type),
      name: `${l.name} copy`.slice(0, 60),
    } as Layer;
    setLayers((ls) => ls.flatMap((o) => (o.id === l.id ? [o, copy] : [o])));
    setSelected([copy.id]);
  };
  const addText = () => {
    const l = typeLayer('text', newId('text'), 'Text', {
      text: 'New text',
      y: 300,
      shadow: 0,
    });
    setLayers((ls) => [...ls, l]);
    setSelected([l.id]);
  };
  const setTheme = (id: string, change: Partial<ThemeConfig>) =>
    patch(
      {
        themes: draft.themes.map((t) => (t.id === id ? { ...t, ...change } : t)),
      },
      `theme-${id}`,
    );
  const addTheme = () => {
    const id = newId('custom').slice(0, 30);
    patch({
      themes: [
        ...draft.themes,
        {
          id,
          name: 'New colour',
          hue: 30,
          saturation: 0.9,
          swatch: hslToHex(30, 0.7, 0.5),
          enabled: true,
        },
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

  const cutLayer = draft.layers.find((l) => l.id === cutting);
  const cutImage = cutLayer?.type === 'image' ? assets?.images.get(cutLayer.file) : undefined;
  const same = <K extends keyof TypeLayer>(key: K) => (types.every((l) => l[key] === types[0]?.[key]) ? types[0]?.[key] : undefined);
  const ids = chosen.map((l) => l.id);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-semibold">Poster admin</h1>
        <button type="button" className={iconButton} aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!past.current.length} onClick={undo}>
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" className={iconButton} aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!future.current.length} onClick={redo}>
          <Redo2 className="h-4 w-4" />
        </button>
        <button type="button" className={button} onClick={signOut}>
          Sign out
        </button>
        <button type="button" className={button} disabled={!dirty || !!busy} onClick={() => edit(() => saved)}>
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
        className={`mt-3 min-h-5 text-sm ${message?.bad || (!message && !busy && unplaced.length) ? 'text-red-500' : 'text-fd-muted-foreground'}`}
      >
        {busy ??
          message?.text ??
          (!hasStore
            ? 'Storage is not connected on Vercel yet, so changes cannot be published.'
            : unplaced.length
              ? `Hidden on the poster: ${unplaced.map((l) => SLOT_LABELS[l.prayer]).join(', ')}.`
              : dirty
                ? 'Saved in this browser. Staff cannot see it until you publish.'
                : 'Everything is published.')}
      </p>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-3 self-start lg:sticky lg:top-20">
          <div className="mx-auto max-w-[calc(100vh-9rem)]">
            <PosterCanvas
              assets={assets}
              options={waiting ? null : options}
              loading={busy || (assets && !assetsReady) ? (busy ?? 'Loading the new design…') : !assets || (date && year?.key !== yearUrl) ? 'Loading…' : null}
              selected={selected}
              onSelect={(s) => {
                setSelected(s);
                if (s.length) setTab('layers');
              }}
              onDrag={(layers, first) => setLayers(() => layers, 'drag', first)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-fd-muted-foreground">
            <span>Preview date</span>
            <input
              type="date"
              aria-label="Preview date"
              value={date}
              onChange={(e) => {
                if (!e.target.value) return;
                setDate(e.target.value);
                setPreviewTheme(null);
              }}
              className="rounded-lg border border-fd-border bg-transparent px-3 py-2 text-fd-foreground"
            />
            <span className="ml-auto">{theme.name}</span>
          </div>
          <p className="text-sm text-fd-muted-foreground">Drag to move. Pull a corner to resize. Hold Shift to select more than one.</p>
        </div>

        <div>
          <div role="tablist" className="mb-5 flex gap-1 rounded-lg border border-fd-border p-1">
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

          {tab === 'layers' && (
            <>
              {chosen.length > 0 && (
                <Section title={one ? one.name : `${chosen.length} layers selected`}>
                  {chosen.some((l) => l.type !== 'pattern') && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            ['left', 'Align left', AlignStartVertical],
                            ['centre', 'Align centre', AlignCenterVertical],
                            ['right', 'Align right', AlignEndVertical],
                            ['top', 'Align top', AlignStartHorizontal],
                            ['middle', 'Align middle', AlignCenterHorizontal],
                            ['bottom', 'Align bottom', AlignEndHorizontal],
                          ] as const
                        ).map(([edge, label, Icon]) => (
                          <button key={edge} type="button" className={iconButton} aria-label={label} title={label} onClick={() => align(edge)}>
                            <Icon className="h-4 w-4" />
                          </button>
                        ))}
                        <button
                          type="button"
                          className={iconButton}
                          aria-label="Space evenly across"
                          title="Space evenly across"
                          disabled={chosen.length < 3}
                          onClick={() => distribute('x')}
                        >
                          <AlignHorizontalSpaceAround className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          className={iconButton}
                          aria-label="Space evenly down"
                          title="Space evenly down"
                          disabled={chosen.length < 3}
                          onClick={() => distribute('y')}
                        >
                          <AlignVerticalSpaceAround className="h-4 w-4" />
                        </button>
                      </div>
                      {chosen.length > 1 && (
                        <div className="flex gap-4 text-sm">
                          {(
                            [
                              ['poster', 'Align to the poster'],
                              ['each', 'Align to each other'],
                            ] as const
                          ).map(([id, label]) => (
                            <label key={id} className="flex items-center gap-2">
                              <input type="radio" name="alignto" className="accent-emerald-500" checked={alignTo === id} onChange={() => setAlignTo(id)} />
                              {label}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <Check label="Changes colour daily" checked={chosen.every((l) => l.daily)} onChange={(v) => setLayer(ids, { daily: v })} />
                  <Slider label="Opacity" min={0} max={1} step={0.05} value={chosen[0].opacity} onChange={(v) => setLayer(ids, { opacity: v }, 'opacity')} />

                  {one && one.type !== 'pattern' && (
                    <div className="grid grid-cols-2 gap-3">
                      <NumberBox label="Across" value={one.x} onChange={(v) => setLayer([one.id], { x: v }, 'x')} />
                      <NumberBox label="Down" value={one.y} onChange={(v) => setLayer([one.id], { y: v }, 'y')} />
                    </div>
                  )}

                  {one?.type === 'image' && (
                    <>
                      {one.daily && (
                        <Slider
                          label="Extra colour for pale or grey parts"
                          min={0}
                          max={1}
                          step={0.05}
                          value={one.tint}
                          onChange={(v) => setLayer([one.id], { tint: v }, 'tint')}
                        />
                      )}
                      <label className="flex items-center gap-3 text-sm text-fd-muted-foreground">
                        Blending
                        <select
                          value={one.blend}
                          onChange={(e) =>
                            setLayer([one.id], {
                              blend: e.target.value as Blend,
                            })
                          }
                          className={`${field} bg-fd-background text-fd-foreground`}
                        >
                          {BLENDS.map((b) => (
                            <option key={b} value={b}>
                              {b === 'source-over' ? 'Normal' : b === 'lighter' ? 'Add' : b.charAt(0).toUpperCase() + b.slice(1).replace('-', ' ')}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" className={button} disabled={!!busy || !hasStore} onClick={() => setCutting(one.id)}>
                          Cut out a part
                        </button>
                        <button
                          type="button"
                          className={button}
                          onClick={() => {
                            const img = assets?.images.get(one.file);
                            if (!img) return;
                            const k = POSTER_SIZE / Math.min(img.naturalWidth, img.naturalHeight);
                            const [w, h] = [img.naturalWidth * k, img.naturalHeight * k];
                            setLayer([one.id], {
                              w,
                              h,
                              x: (POSTER_SIZE - w) / 2,
                              y: (POSTER_SIZE - h) / 2,
                            });
                          }}
                        >
                          Fill the poster
                        </button>
                      </div>
                    </>
                  )}

                  {one?.type === 'pattern' && (
                    <>
                      <label className="flex items-center gap-3 text-sm text-fd-muted-foreground">
                        Show inside
                        <select
                          value={one.clip ?? ''}
                          onChange={(e) =>
                            setLayer([one.id], {
                              clip: e.target.value || null,
                            } as Partial<Layer>)
                          }
                          className={`${field} bg-fd-background text-fd-foreground`}
                        >
                          <option value="">The whole poster</option>
                          {draft.layers
                            .filter((l) => l.type === 'image')
                            .map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <Check label="Only at the top and bottom" checked={one.bands} onChange={(v) => setLayer([one.id], { bands: v } as Partial<Layer>)} />
                    </>
                  )}

                  {allTypes && (
                    <>
                      {one?.type === 'text' && (
                        <input
                          aria-label="Text"
                          value={one.text}
                          maxLength={120}
                          onChange={(e) =>
                            setLayer(
                              [one.id],
                              {
                                text: e.target.value,
                                name: e.target.value.slice(0, 40) || 'Text',
                              },
                              'text',
                            )
                          }
                          className={field}
                        />
                      )}
                      <Slider label="Size" min={10} max={300} step={1} value={types[0].size} onChange={(v) => setLayer(ids, { size: v }, 'size')} />
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Colour"
                          value={types[0].color}
                          disabled={types.every((l) => l.daily)}
                          onChange={(e) => setLayer(ids, { color: e.target.value }, 'color')}
                          className={swatch}
                        />
                        <select
                          aria-label="Font"
                          value={same('font') ?? ''}
                          onChange={(e) => setLayer(ids, { font: e.target.value })}
                          className={`${field} bg-fd-background`}
                        >
                          {same('font') === undefined && <option value="">Different fonts</option>}
                          {POSTER_FONTS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                          {types.some((l) => !POSTER_FONTS.some((f) => f.id === l.font)) && same('font') !== undefined && (
                            <option value={same('font')}>Your font</option>
                          )}
                        </select>
                        <FileButton label="Upload font" accept=".woff2,.woff,.ttf,.otf" disabled={!!busy || !hasStore} onFiles={([f]) => uploadFont(f)} />
                      </div>
                      <Slider label="Shadow" min={0} max={1} step={0.05} value={types[0].shadow} onChange={(v) => setLayer(ids, { shadow: v }, 'shadow')} />
                      {types.every((l) => l.type === 'time') && (
                        <>
                          <div className="flex flex-wrap gap-4 text-sm">
                            {(
                              [
                                ['stacked', 'Hour above minutes'],
                                ['line', 'One line, like 04:49'],
                              ] as const
                            ).map(([id, label]) => (
                              <label key={id} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name="format"
                                  className="accent-emerald-500"
                                  checked={same('format') === id}
                                  onChange={() => setLayer(ids, { format: id })}
                                />
                                {label}
                              </label>
                            ))}
                          </div>
                          {same('format') === 'stacked' ? (
                            <Slider
                              label="Gap between hour and minutes"
                              min={10}
                              max={300}
                              step={1}
                              value={types[0].gap}
                              onChange={(v) => setLayer(ids, { gap: v }, 'gap')}
                            />
                          ) : (
                            <Check label="Add am and pm" checked={types.every((l) => l.ampm)} onChange={(v) => setLayer(ids, { ampm: v })} />
                          )}
                        </>
                      )}
                    </>
                  )}
                </Section>
              )}

              <Section title="Layers" hint="Top of the list is in front. The palette icon makes a layer change colour daily.">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    onClick={() => setSelected(draft.layers.filter((l) => l.type === 'time' && l.visible).map((l) => l.id))}
                  >
                    Select all times
                  </button>
                  <FileButton label="Add picture" accept="image/png,image/jpeg,image/webp" multiple disabled={!!busy || !hasStore} onFiles={addPictures} />
                  <button type="button" className={button} onClick={addText}>
                    Add text
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      const l = patternLayer(newId('pattern'));
                      setLayers((ls) => insertArt(ls, [l]));
                      setSelected([l.id]);
                    }}
                  >
                    Add pattern
                  </button>
                </div>
                <ul className="space-y-1">
                  {[...draft.layers].reverse().map((l) => {
                    const index = draft.layers.indexOf(l);
                    const active = selected.includes(l.id);
                    return (
                      <li
                        key={l.id}
                        draggable
                        onDragStart={() => (dragRow.current = l.id)}
                        onDragOver={(e) => dragRow.current && e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragRow.current && dragRow.current !== l.id) reorder(dragRow.current, index);
                          dragRow.current = null;
                        }}
                        onDragEnd={() => (dragRow.current = null)}
                        className={`group flex items-center gap-1 rounded-md border px-1 py-0.5 ${active ? 'border-sky-500 bg-fd-accent' : 'border-transparent hover:bg-fd-accent/50'}`}
                      >
                        <button
                          type="button"
                          aria-label={`${l.visible ? 'Hide' : 'Show'} ${l.name}`}
                          title={l.visible ? 'Hide' : 'Show'}
                          className="p-1.5"
                          onClick={() => setLayer([l.id], { visible: !l.visible })}
                        >
                          {l.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4 opacity-40" />}
                        </button>
                        <button
                          type="button"
                          aria-pressed={active}
                          className={`min-w-0 flex-1 truncate py-1 text-left text-sm ${l.visible ? '' : 'opacity-50'}`}
                          onClick={(e) =>
                            setSelected(e.shiftKey || e.ctrlKey || e.metaKey ? (active ? selected.filter((s) => s !== l.id) : [...selected, l.id]) : [l.id])
                          }
                        >
                          {l.name}
                        </button>
                        <button
                          type="button"
                          aria-label={`${l.name} changes colour daily`}
                          aria-pressed={l.daily}
                          title="Changes colour daily"
                          className={`rounded p-1.5 ${l.daily ? 'text-emerald-500' : 'opacity-30 hover:opacity-100'}`}
                          onClick={() => setLayer([l.id], { daily: !l.daily })}
                        >
                          <Palette className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`${l.locked ? 'Unlock' : 'Lock'} ${l.name}`}
                          title={l.locked ? 'Unlock' : 'Lock'}
                          className={`p-1.5 ${l.locked ? '' : 'opacity-30 hover:opacity-100'}`}
                          onClick={() => setLayer([l.id], { locked: !l.locked })}
                        >
                          {l.locked ? <Lock className="h-4 w-4" /> : <LockOpen className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          aria-label={`Bring ${l.name} forward`}
                          title="Forward"
                          className="p-1 opacity-50 hover:opacity-100 disabled:opacity-10"
                          disabled={index === draft.layers.length - 1}
                          onClick={() => reorder(l.id, index + 1)}
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Send ${l.name} back`}
                          title="Back"
                          className="p-1 opacity-50 hover:opacity-100 disabled:opacity-10"
                          disabled={index === 0}
                          onClick={() => reorder(l.id, index - 1)}
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                        {l.type !== 'time' && (
                          <>
                            <button
                              type="button"
                              aria-label={`Copy ${l.name}`}
                              title="Copy"
                              className="p-1 opacity-50 hover:opacity-100"
                              onClick={() => duplicate(l)}
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${l.name}`}
                              title={l.locked ? 'Unlock it first' : 'Delete'}
                              className="p-1 opacity-50 hover:opacity-100 disabled:opacity-10"
                              disabled={l.locked}
                              onClick={() => removeLayers([l.id])}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </Section>

              <Section title="Image editor" hint="Edit the pictures, add text and effects. Effects such as shadows come back with your design.">
                <div className="space-y-2 text-sm">
                  {(
                    [
                      ['last', 'Last saved design', kept.last],
                      ['before', 'The saved design before that', kept.before],
                      ['poster', 'This poster’s design', true],
                      ['blank', 'Blank', true],
                    ] as const
                  )
                    .filter(([, , available]) => available)
                    .map(([id, label, work]) => (
                      <label key={id} className="flex items-center gap-2">
                        <input type="radio" name="editor-from" className="accent-emerald-500" checked={source === id} onChange={() => setFrom(id)} />
                        {label}
                        {typeof work === 'object' && (
                          <span className="text-fd-muted-foreground">
                            {new Date(work.at).toLocaleString([], {
                              day: 'numeric',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </label>
                    ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} disabled={!!busy || !hasStore || waiting} onClick={openEditor}>
                    Open the editor
                  </button>
                  <FileButton label="Open a PSD in the editor" accept=".psd,.psb" disabled={!!busy || !hasStore || waiting} onFiles={([f]) => editPsd(f)} />
                </div>
              </Section>

              <Section title="Start a new design" hint="This replaces the pictures and text. Your prayer times stay, ready to drag into place.">
                <div className="flex flex-wrap gap-2">
                  <FileButton
                    label="Upload new background"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!!busy || !hasStore}
                    onFiles={([f]) => newBackground(f)}
                  />
                  <FileButton label="Open layered PSD" accept=".psd,.psb" disabled={!!busy || !hasStore} onFiles={([f]) => openPsd(f)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button}
                    onClick={() => {
                      setSelected([]);
                      patch({
                        layers: DEFAULT_CONFIG.layers.map((l) => ({ ...l })),
                      });
                    }}
                  >
                    Use original design
                  </button>
                  <button
                    type="button"
                    className={button}
                    disabled={!previous}
                    onClick={() => {
                      if (!previous) return;
                      setSelected([]);
                      edit(() => previous);
                      setMessage({
                        text: 'This is the version before your last publish. Publish to bring it back.',
                      });
                    }}
                  >
                    Load previous version
                  </button>
                </div>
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
                            setTheme(t.id, {
                              swatch: e.target.value,
                              ...hexToTheme(e.target.value),
                            });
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
                        className={field}
                      />
                      <button type="button" className={`${button} px-2 py-1.5`} onClick={() => setPreviewTheme(t.id)}>
                        Show
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${t.name}`}
                        className={`${button} px-2 py-2`}
                        disabled={t.enabled && enabled.length === 1}
                        onClick={() =>
                          patch({
                            themes: draft.themes.filter((o) => o.id !== t.id),
                          })
                        }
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
                <div className="space-y-2">
                  {POSTER_PATTERNS.slice(1).map((p) => (
                    <Check
                      key={p.id}
                      label={p.name}
                      checked={draft.patterns.includes(p.id)}
                      onChange={(v) =>
                        patch({
                          patterns: POSTER_PATTERNS.slice(1)
                            .map((o) => o.id as string)
                            .filter((id) => (id === p.id ? v : draft.patterns.includes(id))),
                        })
                      }
                    />
                  ))}
                </div>
              </Section>
            </>
          )}

          {tab === 'caption' && (
            <>
              <Section title="Caption text" hint="Staff copy this with the poster. Words in curly brackets are filled in for each day.">
                <textarea
                  aria-label="Caption text"
                  rows={16}
                  value={draft.caption.template}
                  onChange={(e) => patch({ caption: { ...draft.caption, template: e.target.value } }, 'caption')}
                  className="w-full resize-y rounded-lg border border-fd-border bg-transparent p-3 font-mono text-xs leading-relaxed"
                />
                <div className="flex flex-wrap gap-1.5">
                  {CAPTION_WORDS.map((w) => (
                    <code key={w} className="rounded bg-fd-accent px-1.5 py-0.5 text-xs">{`{${w}}`}</code>
                  ))}
                </div>
                <button
                  type="button"
                  className={button}
                  disabled={draft.caption.template === DEFAULT_CAPTION}
                  onClick={() => patch({ caption: { ...draft.caption, template: DEFAULT_CAPTION } })}
                >
                  Use original caption
                </button>
              </Section>
              <Section title="Hijri date" hint="Worked out by the Umm al-Qura calendar. If the moon sighting in Sri Lanka differs, move it by a day.">
                <label className="flex items-center gap-2 text-sm">
                  <select
                    value={draft.caption.hijriOffset}
                    onChange={(e) => patch({ caption: { ...draft.caption, hijriOffset: Number(e.target.value) } })}
                    className="rounded-lg border border-fd-border bg-fd-background px-2 py-1.5"
                  >
                    {[-2, -1, 0, 1, 2].map((n) => (
                      <option key={n} value={n}>
                        {n === 0 ? 'As calculated' : `${n > 0 ? '+' : '−'}${Math.abs(n)} day${Math.abs(n) > 1 ? 's' : ''}`}
                      </option>
                    ))}
                  </select>
                  {date && <span className="text-fd-muted-foreground">{hijriDate(date, draft.caption.hijriOffset)}</span>}
                </label>
              </Section>
              <PushPanel />
              <Section title="Preview" hint="For the preview date, as staff will see it.">
                <CopyCaption text={options ? buildCaption(draft.caption, date, options.times) : null} rows={10} />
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
                  <FileButton
                    label="Upload timetable (CSV)"
                    accept=".csv,.txt,text/csv,text/plain"
                    disabled={!!busy || !hasStore}
                    onFiles={([f]) => uploadTimes(f)}
                  />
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
                            onClick={() =>
                              patch({
                                times: Object.fromEntries(Object.entries(draft.times).filter(([k]) => k !== y)),
                              })
                            }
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

      {editor && (
        <MiniPaint
          start={editor.start}
          onClose={closeEditor}
          onSend={(design) => {
            setEditor(null);
            useDesign(design);
          }}
        />
      )}
      {cutting && cutImage && <CutOut artwork={cutImage} busy={!!busy} onSave={saveCut} onClose={closeCut} />}
    </div>
  );
}
