import 'server-only';
import webpush, { type PushSubscription } from 'web-push';
import { readJson, storeReady, writeStored } from '@/lib/poster-store';
import { captionTime } from '@/lib/poster-caption';
import { normalizeConfig, timesUrl } from '@/lib/poster-config';
import { formatLongDate, getColomboNow, type PrayerTimesMap } from '@/lib/prayer-times';

/** Morning reminders, sent as web push notifications. Keys and devices are kept in the poster storage. */

const MAX_DEVICES = 40;
const json = (v: unknown) => Buffer.from(JSON.stringify(v));

interface Device extends PushSubscription {
  label: string;
  addedAt: string;
}
interface PushState {
  lastDate?: string;
  lastSentAt?: string;
  lastSent?: number;
  lastFailed?: number;
}

/** The site's own push keys, made once and kept in private storage, so nothing needs setting up in Vercel. */
async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const saved = (await readJson('push-keys.json')) as { publicKey?: string; privateKey?: string } | null;
  if (saved?.publicKey && saved.privateKey) return { publicKey: saved.publicKey, privateKey: saved.privateKey };
  const made = webpush.generateVAPIDKeys();
  await writeStored('push-keys.json', json(made), 'application/json');
  return made;
}

export async function publicKey(): Promise<string | null> {
  return storeReady() ? (await keys()).publicKey : null;
}

async function devices(): Promise<Device[]> {
  const saved = (await readJson('push-devices.json')) as { devices?: Device[] } | null;
  return Array.isArray(saved?.devices) ? saved.devices : [];
}
const saveDevices = (list: Device[]) => writeStored('push-devices.json', json({ devices: list }), 'application/json');

export async function readState(): Promise<PushState & { devices: { label: string; addedAt: string }[] }> {
  const [state, list] = await Promise.all([readJson('push-state.json'), devices()]);
  return { ...((state as PushState) ?? {}), devices: list.map(({ label, addedAt }) => ({ label, addedAt })) };
}

/** Checks a subscription from a browser before keeping it. */
export function readSubscription(input: unknown): PushSubscription | null {
  const s = input as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (!s || typeof s.endpoint !== 'string' || s.endpoint.length > 1000) return null;
  try {
    if (new URL(s.endpoint).protocol !== 'https:') return null;
  } catch {
    return null;
  }
  const { p256dh, auth } = s.keys ?? {};
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || p256dh.length > 200 || auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}

export async function addDevice(sub: PushSubscription, label: string): Promise<'added' | 'full'> {
  const list = (await devices()).filter((d) => d.endpoint !== sub.endpoint);
  if (list.length >= MAX_DEVICES) return 'full';
  list.push({ ...sub, label: label.slice(0, 40) || 'Phone', addedAt: new Date().toISOString() });
  await saveDevices(list);
  return 'added';
}

export async function removeDevice(endpoint: string): Promise<void> {
  const list = await devices();
  const next = list.filter((d) => d.endpoint !== endpoint);
  if (next.length !== list.length) await saveDevices(next);
}

/** What the notification says: the day and Fajr, read from the same timetable the poster uses. */
async function message(origin: string, date: string, test: boolean) {
  let fajr = '';
  try {
    const config = normalizeConfig(await readJson('config.json'));
    const res = await fetch(new URL(timesUrl(config, date.slice(0, 4)), origin));
    const year = res.ok ? ((await res.json()) as Record<string, PrayerTimesMap>) : {};
    if (year[date]) fajr = `Fajr ${captionTime(year[date].fajr)} · `;
  } catch {
    // The reminder still goes without the time.
  }
  return JSON.stringify({
    title: test ? 'Test: salah poster reminder' : 'Today’s salah poster is ready',
    body: `${formatLongDate(date)}. ${fajr}Tap to share it to WhatsApp.`,
    url: `/poster?share=1&date=${date}`,
    tag: `poster-${date}`,
  });
}

/** Sends the day's reminder to every device. Without test it sends once a day at most, however often it is called. */
export async function sendReminders(origin: string, test = false) {
  const date = getColomboNow().dateStr;
  const state = ((await readJson('push-state.json')) as PushState) ?? {};
  if (!test && state.lastDate === date) return { skipped: true, date, sent: 0, failed: 0 };
  if (!test) await writeStored('push-state.json', json({ ...state, lastDate: date }), 'application/json');

  const { publicKey: pub, privateKey } = await keys();
  // The contact must be an https address or an email; a local test server has neither.
  webpush.setVapidDetails(origin.startsWith('https:') ? origin : 'mailto:poster@localhost.test', pub, privateKey);
  const list = await devices();
  const payload = await message(origin, date, test);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    list.map(async (d) => {
      try {
        await webpush.sendNotification(d, payload, { TTL: 6 * 60 * 60, urgency: 'high' });
        sent += 1;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(d.endpoint);
      }
    }),
  );
  if (gone.length) await saveDevices(list.filter((d) => !gone.includes(d.endpoint)));
  const failed = list.length - sent;
  await writeStored('push-state.json', json({ ...state, lastDate: test ? state.lastDate : date, lastSentAt: new Date().toISOString(), lastSent: sent, lastFailed: failed }), 'application/json');
  return { skipped: false, date, sent, failed };
}
