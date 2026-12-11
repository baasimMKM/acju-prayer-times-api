import { guard } from '@/lib/admin-auth';
import { readState, sendReminders } from '@/lib/push';
import { storeReady } from '@/lib/poster-store';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!storeReady()) return Response.json({ devices: [] });
  try {
    return Response.json(await readState(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('admin push', error);
    return Response.json({ error: 'The storage did not answer.' }, { status: 503 });
  }
}

/** Sends a test reminder to every device now. */
export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!storeReady()) return Response.json({ error: 'Storage is not set up yet.' }, { status: 503 });
  try {
    return Response.json(await sendReminders(new URL(request.url).origin, true));
  } catch (error) {
    console.error('admin push test', error);
    return Response.json({ error: 'Sending failed. Try again.' }, { status: 500 });
  }
}
