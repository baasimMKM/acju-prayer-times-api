'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { saveWork, type SavedWork } from '@/lib/draft-store';
import { miniPaintToPsd, readMiniPaint, type MiniPaintWindow } from '@/lib/minipaint-bridge';
import type { PsdDesign } from '@/lib/psd-import';

const IDLE_MS = 1500;

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const button = 'rounded-md border border-white/20 px-3 py-1.5 text-sm text-white hover:bg-white/10 disabled:opacity-40';

interface MiniPaintProps {
  /** The design to open: a saved miniPaint design. */
  start: SavedWork;
  onSend: (design: PsdDesign) => void;
  onClose: () => void;
}

/** miniPaint, a light image editor, in a frame. Its work is kept in this browser as you go. */
export function MiniPaint({ start, onSend, onClose }: MiniPaintProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Loading the editor…');
  const [busy, setBusy] = useState(false);
  const seen = useRef<{ last: unknown; index: number } | null>(null);
  const changedAt = useRef(0);

  const win = () => frame.current?.contentWindow as MiniPaintWindow | null | undefined;

  const save = useCallback(async () => {
    const w = win();
    if (!w) return null;
    const work: SavedWork = { name: 'design.json', file: new Blob([w.FileSave.export_as_json()], { type: 'application/json' }), at: Date.now() };
    await saveWork(work);
    changedAt.current = 0;
    setStatus(`Saved in this browser at ${new Date(work.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
    return work;
  }, []);

  // Open the design once the editor has started.
  useEffect(() => {
    if (ready) return;
    const timer = window.setInterval(async () => {
      const w = win();
      if (!w?.FileOpen || !w.Layers || !w.State || w.document.readyState !== 'complete') return;
      window.clearInterval(timer);
      try {
        await w.FileOpen.load_json(await start.file.text());
        // Show the whole picture and its real size.
        w.document.getElementById('zoom_fit')?.click();
        w.document.dispatchEvent(new MouseEvent('mousemove'));
        // Start with the move tool, unless the person picked another one before.
        if (!w.document.cookie.includes('active_tool')) w.document.getElementById('select')?.click();
        seen.current = { last: w.State.action_history[w.State.action_history_index - 1], index: w.State.action_history_index };
        setReady(true);
        setStatus('Your design is open. Changes save by themselves.');
      } catch {
        setStatus('Your design could not be opened. Press Close and try again.');
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [ready, start]);

  // Autosave: watch miniPaint's undo history, and save when it changes and the person pauses.
  useEffect(() => {
    if (!ready) return;
    const timer = window.setInterval(() => {
      const w = win();
      if (!w || !seen.current) return;
      const { action_history: history, action_history_index: index } = w.State;
      const last = history[index - 1];
      if (last !== seen.current.last || index !== seen.current.index) {
        seen.current = { last, index };
        changedAt.current = Date.now();
        setStatus('Editing…');
      } else if (changedAt.current && Date.now() - changedAt.current > IDLE_MS) {
        save().catch(() => setStatus('This browser could not keep the design. Press Download a copy.'));
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [ready, save]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const act = async (job: (w: MiniPaintWindow) => Promise<void> | void) => {
    const w = win();
    if (!w) return;
    setBusy(true);
    try {
      await save();
      await job(w);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Something went wrong. Try again.');
    }
    setBusy(false);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Image editor" className="fixed inset-0 z-50 flex flex-col bg-[#4e5a5f]">
      <div className="flex flex-wrap items-center gap-2 border-b border-black bg-neutral-900 px-3 py-2">
        <span role="status" className="mr-auto min-w-0 truncate text-sm text-neutral-300">
          {status}
        </span>
        <button
          type="button"
          className={button}
          disabled={!ready || busy}
          onClick={() =>
            act(async () => {
              const work = await save();
              if (!work) return;
              saveFile(work.file, 'poster-design.json');
            })
          }
        >
          Download a copy
        </button>
        <button
          type="button"
          className={button}
          disabled={!ready || busy}
          onClick={() =>
            act(async (w) => {
              setStatus('Making the PSD…');
              saveFile(await miniPaintToPsd(w), 'poster-design.psd');
              setStatus('PSD downloaded.');
            })
          }
        >
          Download as PSD
        </button>
        <button type="button" className={button} disabled={busy} onClick={() => (ready ? act(onClose) : onClose())}>
          Close
        </button>
        <button
          type="button"
          disabled={!ready || busy}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
          onClick={() => act((w) => onSend(readMiniPaint(w)))}
        >
          Use in poster
        </button>
      </div>
      <iframe ref={frame} src="/minipaint/index.html" title="Image editor" className="min-h-0 w-full flex-1 border-0" />
    </div>
  );
}
