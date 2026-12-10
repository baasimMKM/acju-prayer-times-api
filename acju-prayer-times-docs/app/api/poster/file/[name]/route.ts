import { isFileName } from '@/lib/poster-config';
import { readStored } from '@/lib/poster-store';

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  json: 'application/json',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
};

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isFileName(name)) return new Response('Not found', { status: 404 });
  try {
    const body = await readStored(name);
    if (!body) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    return new Response(body, {
      headers: {
        'Content-Type': TYPES[name.split('.')[1]],
        'X-Content-Type-Options': 'nosniff',
        // Every upload gets a new name, so a file never changes.
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  } catch (error) {
    console.error('poster file', error);
    return new Response('Unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
