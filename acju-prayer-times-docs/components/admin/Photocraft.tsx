'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWork, type SavedWork } from '@/lib/draft-store';

/**
 * PhotoCraft's own web build in a frame. It has no way to talk to the page around it, so:
 * - its saves, which are browser downloads, are caught here and kept in this browser;
 * - autosave presses Ctrl+S for the person while they pause;
 * - a file is handed to it through its own Open dialog.
 */

const IDLE_MS = 2500;
const AUTOSAVE_MS = 20_000;
const SAVE_WAIT_MS = 15_000;

type FrameWindow = Window & { HTMLAnchorElement: typeof HTMLAnchorElement; HTMLInputElement: typeof HTMLInputElement; KeyboardEvent: typeof KeyboardEvent; Event: typeof Event; File: typeof File; DataTransfer: typeof DataTransfer; DecompressionStream?: unknown };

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
  const [status, setStatus] = useState('Loading Photocraft. The first time can take a minute…');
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

  const openFile = useCallback(
    (file: Blob, name: string) => {
      const w = win();
      if (!w) return;
      const proto = w.HTMLInputElement.prototype;
      const normal = proto.click;
      const give = (input: HTMLInputElement) => {
        const data = new w.DataTransfer();
        data.items.add(new w.File([file], name));
        input.files = data.files;
        input.dispatchEvent(new w.Event('change', { bubbles: true }));
      };
      const restore = window.setTimeout(() => (proto.click = normal), 5000);
      // Answer PhotoCraft's next file question ourselves instead of showing the computer's file window.
      proto.click = function (this: HTMLInputElement) {
        if (this.type !== 'file') return normal.call(this);
        window.clearTimeout(restore);
        proto.click = normal;
        give(this);
      };
      press('o');
    },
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

  // PhotoCraft removes its loading message once it runs.
  useEffect(() => {
    if (ready) return;
    const timer = window.setInterval(() => {
      const doc = win()?.document;
      if (!doc?.getElementById('photocraft_canvas') || doc.readyState !== 'complete') return;
      const stopped = doc.getElementById('photocraft_stopped');
      if (stopped && !stopped.hidden) setStatus('Photocraft could not start in this browser. Try Chrome or Edge on a computer.');
      else if (!doc.getElementById('photocraft_loading')) setReady(true);
    }, 300);
    return () => window.clearInterval(timer);
  }, [ready]);

  useEffect(() => {
    if (!ready || opened.current) return;
    const timer = window.setTimeout(() => {
      opened.current = true;
      surface()?.focus();
      if (start) {
        openFile(start.file, start.name);
        setStatus('Your design is open. Changes save by themselves.');
      } else setStatus('Ready. Changes save by themselves.');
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
      <iframe ref={frame} src="/photocraft/index.html" title="Photocraft" allow="fullscreen; clipboard-read; clipboard-write" onLoad={onLoad} className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
