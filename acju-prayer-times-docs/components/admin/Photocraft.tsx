'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWork, type SavedWork } from '@/lib/draft-store';

/**
 * PhotoCraft's own web build in a frame. It has no way to talk to the page around it, so:
 * - its saves, which are browser downloads, are caught here and kept in this browser;
 * - autosave presses Ctrl+S for the person while they pause;
 * - a file is handed to it through its own Open dialog.
 */

const BASE = '/photocraft/';
const IDLE_MS = 2500;
const AUTOSAVE_MS = 20_000;
const SAVE_WAIT_MS = 15_000;

type FrameWindow = Window & { HTMLAnchorElement: typeof HTMLAnchorElement; HTMLInputElement: typeof HTMLInputElement; KeyboardEvent: typeof KeyboardEvent; Event: typeof Event; File: typeof File; DataTransfer: typeof DataTransfer; DecompressionStream?: unknown };

type Progress = { step: 'download'; done: number; total: number } | { step: 'start' } | { step: 'failed'; why: string };

/** PhotoCraft's big files by name, kept so the frame does not download them again. */
const files = new Map<string, Blob>();

/** Downloads PhotoCraft's big files, reporting progress. */
async function download(report: (done: number, total: number) => void, signal: AbortSignal) {
  const list = await (await fetch(`${BASE}app/parts.txt`, { cache: 'no-cache', signal })).text();
  const names = list
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[\w.-]+\.part-[a-z]+$/.test(l));
  if (!names.length) throw new Error('missing');
  if (names.every((n) => files.has(n))) return;
  const urls = names.map((n) => `${BASE}app/${n}`);
  // The host does not report file sizes, so they are listed in a file of our own.
  const sizes = (await (await fetch(`${BASE}sizes.json`, { cache: 'no-cache', signal })).json()) as Record<string, number>;
  const total = names.reduce((sum, n) => sum + (sizes[n] ?? 0), 0);
  let done = 0;
  report(0, total);
  for (const [i, url] of urls.entries()) {
    const chunks: BlobPart[] = [];
    const res = await fetch(url, { signal });
    if (!res.ok || !res.body) throw new Error('missing');
    const reader = res.body.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value);
      done += value.length;
      report(done, total);
    }
    files.set(names[i], new Blob(chunks));
  }
}

const megabytes = (n: number) => (n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0);

const button = 'rounded-md border border-white/20 px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-40';

interface PhotocraftProps {
  /** The design to start with, or null to start empty. */
  start: SavedWork | null;
  onSend: (file: File) => void;
  onClose: () => void;
}

export function Photocraft({ start, onSend, onClose }: PhotocraftProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Loading Photocraft…');
  const [progress, setProgress] = useState<Progress>({ step: 'download', done: 0, total: 0 });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const lastInput = useRef(0);
  const lastSave = useRef(0);
  const pressed = useRef(false);
  const waiters = useRef<((work: SavedWork) => void)[]>([]);
  const opened = useRef(false);

  const win = () => frame.current?.contentWindow as FrameWindow | null | undefined;
  const surface = () => win()?.document.getElementById('photocraft_canvas') ?? null;

  const press = useCallback((key: string) => {
    const w = win();
    const target = surface();
    if (!w || !target) return;
    // PhotoCraft ignores keys unless it has the focus, which a button above it takes away.
    w.focus();
    target.focus();
    window.setTimeout(() => {
      for (const type of ['keydown', 'keyup'])
        target.dispatchEvent(new w.KeyboardEvent(type, { key, code: `Key${key.toUpperCase()}`, ctrlKey: true, bubbles: true, cancelable: true }));
    }, 200);
  }, []);

  /** Asks PhotoCraft to save and waits for the file. Null when nothing came, such as with no design open. */
  const save = useCallback(
    () =>
      new Promise<SavedWork | null>((resolve) => {
        const timer = window.setTimeout(() => {
          waiters.current = waiters.current.filter((w) => w !== done);
          resolve(null);
        }, SAVE_WAIT_MS);
        const done = (work: SavedWork) => {
          window.clearTimeout(timer);
          resolve(work);
        };
        waiters.current.push(done);
        press('s');
        // Once more if it was busy the first time.
        window.setTimeout(() => waiters.current.includes(done) && press('s'), SAVE_WAIT_MS / 2);
      }),
    [press],
  );

  /** Hands PhotoCraft a file through its own Open command. Resolves to whether it took it. */
  const openFile = useCallback(
    (file: Blob, name: string) =>
      new Promise<boolean>((resolve) => {
        const w = win();
        if (!w) return resolve(false);
        const proto = w.HTMLInputElement.prototype;
        const normal = proto.click;
        let finished = false;
        const finish = (ok: boolean) => {
          if (finished) return;
          finished = true;
          window.clearInterval(timer);
          proto.click = normal;
          resolve(ok);
        };
        const give = (input: HTMLInputElement) => {
          const data = new w.DataTransfer();
          data.items.add(new w.File([file], name));
          input.files = data.files;
          input.dispatchEvent(new w.Event('change', { bubbles: true }));
        };
        // Usually PhotoCraft asks the browser for a file, which is answered here.
        proto.click = function (this: HTMLInputElement) {
          if (this.type !== 'file') return normal.call(this);
          give(this);
          finish(true);
        };
        // But if the browser would not allow that, it shows its own box with a file button and Ok.
        const started = Date.now();
        let asked = 0;
        const timer = window.setInterval(() => {
          const overlay = w.document.getElementById('rfd-overlay');
          const input = w.document.querySelector<HTMLInputElement>('#rfd-input');
          const ok = overlay?.querySelector<HTMLButtonElement>('button');
          if (overlay && !overlay.classList.contains('hidden') && input && ok) {
            give(input);
            ok.click();
            finish(true);
          } else if (Date.now() - started > 12_000) finish(false);
          else if (Date.now() - asked > 4000) {
            asked = Date.now();
            press('o');
          }
        }, 100);
      }),
    [press],
  );

  const onLoad = () => {
    const w = win();
    if (!w) return;
    const proto = w.HTMLAnchorElement.prototype;
    const normal = proto.click;
    proto.click = function (this: HTMLAnchorElement) {
      if (!this.download || !this.href.startsWith('blob:')) return normal.call(this);
      const { href, download: name } = this;
      // Pictures someone exports on purpose still download as usual.
      if (!/\.psd$/i.test(name)) return normal.call(this);
      // Read it now: PhotoCraft lets go of the file straight after.
      w.fetch(href)
        .then((r) => r.blob())
        .then(async (file) => {
          const work = { name, file, at: Date.now() };
          lastSave.current = work.at;
          const waiting = waiters.current;
          waiters.current = [];
          waiting.forEach((f) => f(work));
          await saveWork(work);
          setStatus(`Saved in this browser at ${new Date(work.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
        })
        .catch(() => setStatus('This browser could not keep the save. Press Download a copy.'));
    };
    const touched = () => (lastInput.current = Date.now());
    const watch = (type: string, f: () => void) => w.document.addEventListener(type, f, { capture: true, passive: true });
    watch('pointerdown', () => {
      pressed.current = true;
      touched();
    });
    watch('pointerup', () => {
      pressed.current = false;
      touched();
    });
    watch('pointercancel', () => (pressed.current = false));
    w.document.addEventListener('keydown', (e) => e.isTrusted && touched(), { capture: true });
  };

  useEffect(() => {
    const stop = new AbortController();
    let shown = 0;
    setProgress({ step: 'download', done: 0, total: 0 });
    download((done, total) => {
      // A redraw per chunk would be hundreds a second.
      if (done < total && Date.now() - shown < 100) return;
      shown = Date.now();
      setProgress({ step: 'download', done, total });
    }, stop.signal)
      .then(() => setProgress({ step: 'start' }))
      .catch(() => {
        if (!stop.signal.aborted) setProgress({ step: 'failed', why: 'Photocraft could not be downloaded. Check your internet connection.' });
      });
    return () => stop.abort();
  }, [attempt]);

  const starting = progress.step === 'start';
  useEffect(() => {
    if (!starting || ready) return;
    const timer = window.setTimeout(() => setProgress({ step: 'failed', why: 'Photocraft is not starting. Close other heavy tabs and try again.' }), 120_000);
    return () => window.clearTimeout(timer);
  }, [starting, ready]);

  // Hand the downloaded files to the frame before it asks for them. If this is ever too late, it just downloads them.
  useEffect(() => {
    if (!starting || ready) return;
    const timer = window.setInterval(() => {
      const w = win();
      if (!w || !w.location.pathname.startsWith(BASE)) return;
      window.clearInterval(timer);
      const normal = w.fetch.bind(w);
      w.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const file = files.get(url.split(/[?#]/)[0].split('/').pop() ?? '');
        const Made = (w as unknown as { Response: typeof Response }).Response;
        return file ? Promise.resolve(new Made(file, { headers: { 'Content-Type': 'application/octet-stream' } })) : normal(input, init);
      };
    }, 2);
    return () => window.clearInterval(timer);
  }, [starting, ready]);

  // PhotoCraft removes its loading message once it runs.
  useEffect(() => {
    if (ready || !starting) return;
    const timer = window.setInterval(() => {
      const doc = win()?.document;
      if (!doc?.getElementById('photocraft_canvas') || doc.readyState !== 'complete') return;
      const stopped = doc.getElementById('photocraft_stopped');
      if (stopped && !stopped.hidden) setProgress({ step: 'failed', why: 'Photocraft could not start in this browser. Try Chrome or Edge on a computer.' });
      else if (!doc.getElementById('photocraft_loading')) setReady(true);
    }, 300);
    return () => window.clearInterval(timer);
  }, [ready, starting]);

  useEffect(() => {
    if (!ready || opened.current) return;
    const timer = window.setTimeout(() => {
      opened.current = true;
      surface()?.focus();
      if (!start) return setStatus('Ready. Changes save by themselves.');
      setStatus('Opening your design…');
      openFile(start.file, start.name).then((ok) =>
        setStatus(ok ? 'Your design is open. Changes save by themselves.' : 'Your design did not open by itself. Press Close and try again.'),
      );
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [ready, start, openFile]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const typing = win()?.document.activeElement?.tagName === 'INPUT';
      const due = lastInput.current > lastSave.current && now - lastSave.current > AUTOSAVE_MS && now - lastInput.current > IDLE_MS;
      if (due && !pressed.current && !typing && !waiters.current.length && !document.hidden) press('s');
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ready, press]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const withSave = async (then: (work: SavedWork) => void) => {
    setBusy(true);
    setStatus('Saving…');
    const work = await save();
    setBusy(false);
    if (work) then(work);
    else setStatus('Nothing was saved. Open a design first, and finish any text or transform you are in.');
  };

  const close = async () => {
    if (ready && lastInput.current > lastSave.current) {
      setBusy(true);
      setStatus('Saving…');
      const work = await save();
      setBusy(false);
      if (!work && !window.confirm('Photocraft did not save your last changes. Close anyway?')) {
        setStatus('Not closed. Finish any text or transform you are in, then try again.');
        return;
      }
      if (work) await saveWork(work).catch(() => undefined);
    }
    onClose();
  };

  const percent = progress.step === 'download' ? (progress.total ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0) : 100;

  return (
    <div role="dialog" aria-modal="true" aria-label="Photocraft" className="fixed inset-0 z-50 flex flex-col bg-[#262626]">
      <div className="flex flex-wrap items-center gap-2 border-b border-black bg-neutral-900 px-3 py-2">
        <span role="status" className="mr-auto min-w-0 truncate text-sm text-neutral-300">
          {status}
        </span>
        <button
          type="button"
          className={button}
          disabled={!ready || busy}
          onClick={() =>
            withSave((work) => {
              const url = URL.createObjectURL(work.file);
              const a = document.createElement('a');
              a.href = url;
              a.download = work.name;
              a.click();
              window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
            })
          }
        >
          Download a copy
        </button>
        <button type="button" className={button} disabled={busy} onClick={close}>
          Close
        </button>
        <button
          type="button"
          disabled={!ready || busy}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
          onClick={() => withSave((work) => onSend(new File([work.file], work.name)))}
        >
          Use in poster
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        {starting && (
          <iframe ref={frame} src={`${BASE}index.html`} title="Photocraft" allow="fullscreen; clipboard-read; clipboard-write" onLoad={onLoad} className="h-full w-full border-0" />
        )}
        {!ready && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#262626] p-6">
            <div className="w-full max-w-sm space-y-4 text-center text-neutral-200">
              {progress.step === 'failed' ? (
                <>
                  <p role="alert" className="text-sm">
                    {progress.why}
                  </p>
                  <button type="button" className={button} onClick={() => setAttempt((n) => n + 1)}>
                    Try again
                  </button>
                </>
              ) : (
                <>
                  <p className="font-medium">{progress.step === 'download' ? 'Loading Photocraft' : 'Starting Photocraft'}</p>
                  <div
                    role="progressbar"
                    aria-label="Loading Photocraft"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="h-2.5 overflow-hidden rounded-full bg-white/15"
                  >
                    <div
                      className={`h-full rounded-full bg-emerald-500 transition-[width] duration-200 ${progress.step === 'start' ? 'animate-pulse' : ''}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <p className="text-sm tabular-nums text-neutral-400">
                    {progress.step === 'download'
                      ? progress.total
                        ? `${percent}%, ${megabytes(progress.done)} of ${megabytes(progress.total)} MB`
                        : 'Connecting…'
                      : 'Almost ready…'}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
