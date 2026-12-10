import { randomBytes } from 'node:crypto';
import { guard } from '@/lib/admin-auth';
import { storeReady, writeStored } from '@/lib/poster-store';
import { validateYear } from '@/lib/poster-times';

const MAX_BYTES = 4_000_000;

/** Goes by the file's own contents, not the name or type the browser claims. */
function fileType(b: Buffer): { ext: string; type: string } | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { ext: 'png', type: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return { ext: 'webp', type: 'image/webp' };
  const tag = b.toString('latin1', 0, 4);
  if (tag === 'wOF2') return { ext: 'woff2', type: 'font/woff2' };
  if (tag === 'wOFF') return { ext: 'woff', type: 'font/woff' };
  if (tag === 'OTTO') return { ext: 'otf', type: 'font/otf' };
  if (b.length > 4 && b.readUInt32BE(0) === 0x00010000) return { ext: 'ttf', type: 'font/ttf' };
  return null;
}

export async function POST(request: Request) {
  const denied = await guard(request);
  if (denied) return denied;
  if (!storeReady()) return Response.json({ error: 'Storage is not set up yet.' }, { status: 503 });

  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length || body.length > MAX_BYTES)
    return Response.json({ error: 'That file is too big. The limit is 4 MB.' }, { status: 413 });

  const id = randomBytes(12).toString('hex');
  try {
    if (request.headers.get('content-type')?.startsWith('application/json')) {
      let year: ReturnType<typeof validateYear> = null;
      try {
        year = validateYear(JSON.parse(body.toString('utf8')));
      } catch {}
      if (!year) return Response.json({ error: 'Those prayer times are not complete.' }, { status: 400 });
      const name = `${id}.json`;
      await writeStored(name, Buffer.from(JSON.stringify(year.times)), 'application/json');
      return Response.json({ name, year: year.year });
    }
    const image = fileType(body);
    if (!image) return Response.json({ error: 'Upload a PNG, JPG or WebP picture, or a font file.' }, { status: 415 });
    const name = `${id}.${image.ext}`;
    await writeStored(name, body, image.type);
    return Response.json({ name });
  } catch (error) {
    console.error('admin upload', error);
    return Response.json({ error: 'The storage did not answer. Try again in a minute.' }, { status: 503 });
  }
}
