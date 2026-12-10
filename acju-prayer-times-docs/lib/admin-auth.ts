import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

const COOKIE = 'poster_admin';
const DAYS = 7;
export const MIN_PASSWORD = 10;

const digest = (s: string) => createHash('sha256').update(s).digest();

/** The password comes only from the ADMIN_PASSWORD setting on Vercel. Short ones are treated as not set. */
function password(): string | null {
  const p = process.env.ADMIN_PASSWORD?.trim();
  return p && p.length >= MIN_PASSWORD ? p : null;
}

export const adminReady = () => password() !== null;

// Changing the password changes the key, which signs everyone out.
const sign = (value: string, key: string) =>
  createHmac('sha256', digest(`poster-admin:${key}`)).update(value).digest('hex');

export function passwordMatches(attempt: unknown): boolean {
  const p = password();
  return p !== null && typeof attempt === 'string' && timingSafeEqual(digest(attempt.trim()), digest(p));
}

export async function startSession() {
  const p = password();
  if (!p) return;
  const expires = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires, p)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin(): Promise<boolean> {
  const p = password();
  const [expires, mac] = ((await cookies()).get(COOKIE)?.value ?? '').split('.');
  if (!p || !expires || !mac) return false;
  return timingSafeEqual(digest(mac), digest(sign(expires, p))) && Number(expires) > Date.now();
}

/** Blocks requests sent from other websites. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  try {
    return origin !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** A response to send back when the request is not allowed, or null when it is. */
export async function guard(request: Request): Promise<Response | null> {
  if (request.method !== 'GET' && !sameOrigin(request))
    return Response.json({ error: 'This request came from another site.' }, { status: 403 });
  if (!(await isAdmin())) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  return null;
}
