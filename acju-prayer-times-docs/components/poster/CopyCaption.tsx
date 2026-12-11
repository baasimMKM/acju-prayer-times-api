'use client';

import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Copies text, with a fallback for browsers that block the clipboard. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.position = 'fixed';
    box.style.opacity = '0';
    document.body.appendChild(box);
    box.select();
    const done = document.execCommand('copy');
    box.remove();
    return done;
  }
}

/** The day's caption, ready to copy and paste under the poster. */
export function CopyCaption({ text, rows = 12 }: { text: string | null; rows?: number }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => setCopied(null), [text]);

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium">Caption</h2>
        <button
          type="button"
          disabled={!text}
          onClick={async () => setCopied(text ? await copyText(text) : false)}
          className="inline-flex items-center gap-2 rounded-lg border border-fd-border px-3 py-1.5 text-sm transition-colors hover:bg-fd-accent disabled:opacity-40"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copied' : 'Copy caption'}
        </button>
      </div>
      <textarea
        readOnly
        aria-label="Caption"
        rows={rows}
        value={text ?? ''}
        placeholder="The caption appears with the poster."
        onFocus={(e) => e.currentTarget.select()}
        className="w-full resize-y rounded-lg border border-fd-border bg-fd-card p-3 font-mono text-xs leading-relaxed"
      />
      {copied === false && (
        <p role="alert" className="text-sm text-red-500">
          Copying was blocked. Select the text above and copy it yourself.
        </p>
      )}
    </section>
  );
}
