'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

export function AdminLogin({ ready }: { ready: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) {
        router.refresh();
        return;
      }
      setError(body.error ?? 'Could not sign in. Try again.');
    } catch {
      setError('Could not sign in. Check your connection.');
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto w-full max-w-sm px-4 py-20">
      <h1 className="text-xl font-semibold">Poster admin</h1>
      {ready ? (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input type="text" name="username" value="poster-admin" autoComplete="username" readOnly hidden />
          <label className="block space-y-2">
            <span className="text-sm font-medium">Password</span>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-fd-border bg-transparent px-3 py-2"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-fd-primary px-4 py-2.5 font-medium text-fd-primary-foreground disabled:opacity-40"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-fd-muted-foreground">
          No password has been set yet. On Vercel, add a setting called <code>ADMIN_PASSWORD</code> with at least 10
          characters, then redeploy.
        </p>
      )}
    </div>
  );
}
