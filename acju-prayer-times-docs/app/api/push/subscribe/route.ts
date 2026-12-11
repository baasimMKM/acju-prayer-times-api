import { sameOrigin } from '@/lib/admin-auth';
import { addDevice, readSubscription, removeDevice } from '@/lib/push';

export const dynamic = 'force-dynamic';

const recent = new Map<string, number[]>();
/** At most 10 changes a minute from one address. */
function limited(request: Request): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60_000);
  hits.push(now);
  recent.set(ip, hits);
  return hits.length > 10;
}

export async function POST(request: Request) {
  if (!sameOrigin(request) || limited(request)) return Response.json({ error: 'Not allowed.' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { subscription?: unknown; label?: unknown } | null;
  const sub = readSubscription(body?.subscription);
  if (!sub) return Response.json({ error: 'This browser sent an unusable subscription.' }, { status: 400 });
  try {
    const result = await addDevice(sub, typeof body?.label === 'string' ? body.label : '');
    if (result === 'full') return Response.json({ error: 'Too many devices have reminders. Ask the admin to clear some.' }, { status: 409 });
    return Response.json({ ok: true });
  } catch (error) {
    console.error('push subscribe', error);
    return Response.json({ error: 'The reminder could not be saved. Try again.' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request) || limited(request)) return Response.json({ error: 'Not allowed.' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string') return Response.json({ error: 'Nothing to remove.' }, { status: 400 });
  try {
    await removeDevice(body.endpoint);
    return Response.json({ ok: true });
  } catch (error) {
    console.error('push unsubscribe', error);
    return Response.json({ error: 'Try again.' }, { status: 503 });
  }
}
