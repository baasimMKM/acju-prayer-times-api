import { publicKey } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const key = await publicKey();
    if (!key) return Response.json({ error: 'Reminders are not set up yet.' }, { status: 503 });
    return Response.json({ publicKey: key }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('push key', error);
    return Response.json({ error: 'Reminders are not available right now.' }, { status: 503 });
  }
}
