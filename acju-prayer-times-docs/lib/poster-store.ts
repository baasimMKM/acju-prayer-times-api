import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { get, put } from '@vercel/blob';

/** Admin uploads and settings. Vercel Blob in production, a local folder while developing. */

const devDir = process.env.NODE_ENV !== 'production' ? process.env.POSTER_DEV_STORE : undefined;
const access = process.env.POSTER_BLOB_ACCESS === 'public' ? 'public' : 'private';

export const storeReady = () =>
  Boolean(devDir || process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

export async function readStored(name: string, useCache = true): Promise<ArrayBuffer | null> {
  if (devDir) {
    try {
      const b = await readFile(join(devDir, name));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    } catch {
      return null;
    }
  }
  const found = await get(`poster/${name}`, { access, useCache });
  if (!found || found.statusCode !== 200) return null;
  return new Response(found.stream).arrayBuffer();
}

export async function writeStored(name: string, body: Buffer, contentType: string): Promise<void> {
  if (devDir) {
    await mkdir(devDir, { recursive: true });
    await writeFile(join(devDir, name), body);
    return;
  }
  await put(`poster/${name}`, body, { access, contentType, addRandomSuffix: false, allowOverwrite: true });
}

export async function readJson(name: string): Promise<unknown> {
  const raw = await readStored(name, false);
  return raw ? JSON.parse(new TextDecoder().decode(raw)) : null;
}
