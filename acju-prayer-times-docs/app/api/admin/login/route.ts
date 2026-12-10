import { adminReady, endSession, passwordMatches, sameOrigin, startSession } from '@/lib/admin-auth';

const WINDOW = 10 * 60_000;
const LIMIT = 8;
const attempts = new Map<string, { count: number; until: number }>();

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'This request came from another site.' }, { status: 403 });
  if (!adminReady()) return Response.json({ error: 'The admin password is not set up yet.' }, { status: 503 });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
  const now = Date.now();
  if (attempts.size > 1000) attempts.clear();
  const seen = attempts.get(ip);
  const entry = seen && seen.until > now ? seen : { count: 0, until: now + WINDOW };
  entry.count++;
  attempts.set(ip, entry);
  if (entry.count > LIMIT)
    return Response.json({ error: 'Too many tries. Wait 10 minutes and try again.' }, { status: 429 });

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (!passwordMatches(body?.password)) {
    await new Promise((r) => setTimeout(r, 800));
    return Response.json({ error: 'That password is not right.' }, { status: 401 });
  }
  attempts.delete(ip);
  await startSession();
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'This request came from another site.' }, { status: 403 });
  await endSession();
  return Response.json({ ok: true });
}
