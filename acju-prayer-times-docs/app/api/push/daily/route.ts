import { sendReminders } from '@/lib/push';
import { storeReady } from '@/lib/poster-store';

export const dynamic = 'force-dynamic';

/** Called by the Vercel cron at about 4 AM Colombo time. Sends once a day at most, so calling it again does nothing. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get('authorization') !== `Bearer ${secret}`) return new Response('Not allowed', { status: 401 });
  if (!storeReady()) return Response.json({ error: 'Storage is not set up.' }, { status: 503 });
  try {
    return Response.json(await sendReminders(new URL(request.url).origin), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('push daily', error);
    return Response.json({ error: 'Sending failed.' }, { status: 500 });
  }
}
