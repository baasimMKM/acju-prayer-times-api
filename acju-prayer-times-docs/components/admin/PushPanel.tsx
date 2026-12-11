'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

interface PushInfo {
  devices: { label: string; addedAt: string }[];
  lastSentAt?: string;
  lastSent?: number;
  lastFailed?: number;
  error?: string;
}

const when = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Colombo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'never';

/** Who gets the 4 AM reminder, and a button to send a test now. */
export function PushPanel() {
  const [info, setInfo] = useState<PushInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/admin/push', { cache: 'no-store' })
      .then((r) => r.json() as Promise<PushInfo>)
      .then(setInfo)
      .catch(() => setInfo({ devices: [], error: 'Could not load the reminder list.' }));
  }, []);
  useEffect(load, [load]);

  const test = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/admin/push', { method: 'POST' });
      const out = (await res.json()) as { sent?: number; failed?: number; error?: string };
      if (!res.ok) throw new Error(out.error);
      setNote(`Sent to ${out.sent} device${out.sent === 1 ? '' : 's'}${out.failed ? `, ${out.failed} did not get it` : ''}.`);
      load();
    } catch (err) {
      setNote(err instanceof Error && err.message ? err.message : 'Sending failed.');
    }
    setBusy(false);
  };

  const count = info?.devices.length ?? 0;
  return (
    <section className="space-y-3 border-t border-fd-border py-5">
      <div>
        <h2 className="text-sm font-medium">Morning reminder</h2>
        <p className="mt-1 text-sm text-fd-muted-foreground">
          At about 4 AM each day, phones that turned it on (on the poster page) get a notification. Tapping it opens today’s poster with Share to WhatsApp.
        </p>
      </div>
      {info?.error ? (
        <p className="text-sm text-red-500">{info.error}</p>
      ) : (
        <p className="text-sm">
          {info ? `${count} device${count === 1 ? '' : 's'}` : 'Loading…'}
          {info && count > 0 && ` (${info.devices.map((d) => d.label).join(', ')})`}
          {info && ` · Last sent: ${when(info.lastSentAt)}`}
        </p>
      )}
      <button
        type="button"
        disabled={busy || !count}
        onClick={test}
        className="inline-flex items-center gap-2 rounded-lg border border-fd-border px-3 py-2 text-sm hover:bg-fd-accent disabled:opacity-40"
      >
        <Bell className="h-4 w-4" /> {busy ? 'Sending…' : 'Send a test now'}
      </button>
      {note && (
        <p role="status" className="text-sm text-fd-muted-foreground">
          {note}
        </p>
      )}
    </section>
  );
}
