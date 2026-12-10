import { guard } from '@/lib/admin-auth';
import { normalizeConfig } from '@/lib/poster-config';
import { readJson, storeReady, writeStored } from '@/lib/poster-store';

export const dynamic = 'force-dynamic';

const failed = (error: unknown) => {
  console.error('admin config', error);
  return Response.json({ error: 'The storage did not answer. Try again in a minute.' }, { status: 503 });
};

export async function GET(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  try {
    const [saved, previous] = storeReady()
      ? await Promise.all([readJson('config.json'), readJson('config-previous.json')])
      : [null, null];
    return Response.json(
      { config: normalizeConfig(saved), previous: previous ? normalizeConfig(previous) : null, storeReady: storeReady() },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return failed(error);
  }
}

export async function PUT(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!storeReady()) return Response.json({ error: 'Storage is not set up yet.' }, { status: 503 });
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== 'object') return Response.json({ error: 'Nothing to save.' }, { status: 400 });
  try {
    const config = normalizeConfig(body);
    const current = normalizeConfig(await readJson('config.json'));
    const json = (v: unknown) => Buffer.from(JSON.stringify(v));
    await writeStored('config-previous.json', json(current), 'application/json');
    await writeStored('config.json', json(config), 'application/json');
    return Response.json({ config, previous: current });
  } catch (error) {
    return failed(error);
  }
}
