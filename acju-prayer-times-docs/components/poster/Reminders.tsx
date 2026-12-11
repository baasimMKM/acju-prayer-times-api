'use client';

import { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';

type Status = 'loading' | 'unsupported' | 'install' | 'blocked' | 'off' | 'on';

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

/** Turns the 4 AM reminder on or off for this phone or computer. */
export function Reminders() {
  const [status, setStatus] = useState<Status>('loading');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        setStatus(isIos() && !installed() ? 'install' : 'unsupported');
        return;
      }
      if (Notification.permission === 'denied') return setStatus('blocked');
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      setStatus(sub ? 'on' : 'off');
    })().catch(() => setStatus('unsupported'));
  }, []);

  const turnOn = async () => {
    setBusy(true);
    setNote(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setStatus(permission === 'denied' ? 'blocked' : 'off');
        return;
      }
      const res = await fetch('/api/push/key');
      const { publicKey, error } = (await res.json()) as { publicKey?: string; error?: string };
      if (!publicKey) throw new Error(error || 'Reminders are not available right now.');
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
      const label = isIos() ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android phone' : 'Computer';
      const saved = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscription: sub.toJSON(), label }),
      });
      if (!saved.ok) throw new Error(((await saved.json().catch(() => ({}))) as { error?: string }).error || 'The reminder could not be saved.');
      setStatus('on');
      setNote('Done. A reminder comes at about 4 AM each day.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Reminders could not be turned on.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    setNote(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/push/subscribe', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setStatus('off');
    } catch {
      setNote('Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2 rounded-lg border border-fd-border p-3">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <Bell className="h-4 w-4" /> Morning reminder
      </h2>
      <p className="text-sm text-fd-muted-foreground">A notification at about 4 AM. Tap it, then Share to WhatsApp.</p>
      {status === 'on' && (
        <button type="button" disabled={busy} onClick={turnOff} className="inline-flex items-center gap-2 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent">
          <BellOff className="h-4 w-4" /> On for this device. Turn off
        </button>
      )}
      {status === 'off' && (
        <button type="button" disabled={busy} onClick={turnOn} className="inline-flex items-center gap-2 rounded-lg border border-fd-border px-3 py-1.5 text-sm hover:bg-fd-accent">
          <Bell className="h-4 w-4" /> {busy ? 'Turning on…' : 'Turn on for this device'}
        </button>
      )}
      {status === 'install' && (
        <p className="text-sm">
          On iPhone: tap <strong>Share</strong> in Safari, then <strong>Add to Home Screen</strong>. Open the poster from that icon and turn the reminder on there.
        </p>
      )}
      {status === 'blocked' && <p className="text-sm">Notifications are blocked for this site. Allow them in the browser’s site settings, then reload.</p>}
      {status === 'unsupported' && <p className="text-sm text-fd-muted-foreground">This browser cannot show reminders. Try Chrome on Android.</p>}
      {note && (
        <p role="status" className="text-sm text-fd-muted-foreground">
          {note}
        </p>
      )}
    </section>
  );
}
