import { normalizeConfig } from '@/lib/poster-config';
import { readJson, storeReady } from '@/lib/poster-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const saved = storeReady() ? await readJson('config.json') : null;
    return Response.json(normalizeConfig(saved), {
      headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' },
    });
  } catch (error) {
    console.error('poster config', error);
    return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
