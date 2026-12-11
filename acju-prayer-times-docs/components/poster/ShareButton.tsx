'use client';

import { useState } from 'react';
import { Share2 } from 'lucide-react';
import { copyText } from '@/components/poster/CopyCaption';

interface ShareButtonProps {
  canvas: HTMLCanvasElement | null;
  fileName: string;
  caption: string | null;
  disabled: boolean;
  /** Draws attention to the button when the page was opened from the morning reminder. */
  highlight?: boolean;
}

const toFile = (canvas: HTMLCanvasElement, name: string) =>
  new Promise<File>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], name, { type: 'image/png' })) : reject(new Error('png'))), 'image/png'),
  );

/** Opens the phone's share menu with the poster and its caption, ready to send to a WhatsApp group. */
export function ShareButton({ canvas, fileName, caption, disabled, highlight }: ShareButtonProps) {
  const [note, setNote] = useState<string | null>(null);

  const share = async () => {
    if (!canvas) return;
    setNote(null);
    // The caption is copied too: some apps keep the picture but drop the text.
    const copied = caption ? await copyText(caption) : false;
    try {
      const file = await toFile(canvas, fileName);
      const data: ShareData = { files: [file], text: caption ?? undefined };
      if (navigator.canShare?.(data)) {
        await navigator.share(data);
        setNote(copied ? 'If the caption is missing in WhatsApp, paste it: it is copied.' : null);
        return;
      }
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setNote(copied ? 'Caption copied. Paste it under the picture in WhatsApp.' : null);
        return;
      }
      // Computers without a share menu: save the picture and open WhatsApp with the caption.
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNote('This browser cannot share pictures, so the poster was downloaded and the caption copied. Attach the poster in WhatsApp and paste the caption.');
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setNote('Sharing did not work. Use Download PNG and Copy caption instead.');
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={share}
        disabled={disabled}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 font-medium text-[#0b3d1f] transition-opacity hover:opacity-90 disabled:opacity-40 ${
          highlight && !disabled ? 'animate-pulse ring-4 ring-[#25D366]/40' : ''
        }`}
      >
        <Share2 className="h-4 w-4" />
        Share to WhatsApp
      </button>
      {note && (
        <p role="status" className="text-sm text-fd-muted-foreground">
          {note}
        </p>
      )}
    </div>
  );
}
