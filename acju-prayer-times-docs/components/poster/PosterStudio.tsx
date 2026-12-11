'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import { loadPosterAssets, patternForDate, POSTER_SIZE, posterFileName, renderPoster, themeForDate, type PosterAssets } from '@/lib/poster';
import { POSTER_PATTERNS, type ThemeMode } from '@/lib/poster-themes';
import { CopyCaption } from '@/components/poster/CopyCaption';
import { Reminders } from '@/components/poster/Reminders';
import { ShareButton } from '@/components/poster/ShareButton';
import { buildCaption } from '@/lib/poster-caption';
import { DEFAULT_CONFIG, normalizeConfig, timesUrl, type PosterConfig } from '@/lib/poster-config';
import { formatLongDate, getColomboNow, getTomorrowDateStr, type PrayerTimesMap } from '@/lib/prayer-times';

function Choice({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
        active ? 'border-fd-primary bg-fd-accent font-medium text-fd-foreground' : 'border-fd-border text-fd-muted-foreground hover:bg-fd-accent'
      }`}
    >
      {children}
    </button>
  );
}

export function PosterStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<PosterAssets | null>(null);
  const [date, setDate] = useState('');
  const [times, setTimes] = useState<{ date: string; map: PrayerTimesMap } | null>(null);
  const [config, setConfig] = useState<PosterConfig | null>(null);
  const [chosenMode, setChosenMode] = useState<ThemeMode | null>(null);
  const [themeId, setThemeId] = useState<string | null>(null);
  const [patternId, setPatternId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [fromReminder, setFromReminder] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const asked = query.get('date');
    setDate(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : getColomboNow().dateStr);
    setFromReminder(query.get('share') === '1');
    fetch('/api/poster/config')
      .then(async (res) => {
        if (!res.ok) throw new Error('config');
        const next = normalizeConfig(await res.json());
        const loaded = await loadPosterAssets(next.layers);
        setConfig(next);
        setAssets(loaded);
      })
      .catch(() => setError('The poster design could not be loaded. Reload the page to try again.'));
  }, []);

  useEffect(() => {
    if (!date || !config) return;
    const controller = new AbortController();
    setTimes(null);
    setReady(false);
    setError(null);
    fetch(timesUrl(config, date.slice(0, 4)), { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok && res.status !== 404) throw new Error('Prayer times could not be loaded. Try again in a minute.');
        const year = res.ok ? ((await res.json()) as Record<string, PrayerTimesMap>) : {};
        const map = year[date];
        if (!map) throw new Error(`There are no prayer times for ${formatLongDate(date)} yet.`);
        setTimes({ date, map });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error && !(err instanceof TypeError) ? err.message : 'Prayer times could not be loaded. Check your connection.');
      });
    return () => controller.abort();
  }, [date, config]);

  const active = config ?? DEFAULT_CONFIG;
  const mode = chosenMode ?? active.mode;
  const themes = active.themes.filter((t) => t.enabled);
  const theme = date ? (themes.find((t) => t.id === themeId) ?? themeForDate(date, mode, themes)) : themes[0];
  const pattern = date ? (POSTER_PATTERNS.find((p) => p.id === patternId) ?? patternForDate(date, active.patterns)) : POSTER_PATTERNS[0];

  useEffect(() => {
    if (!assets || !config || !times || times.date !== date || !canvasRef.current) return;
    try {
      renderPoster(canvasRef.current, assets, { date, times: times.map, theme, pattern, config });
      setReady(true);
    } catch (err) {
      setReady(false);
      setError(err instanceof Error ? err.message : 'The poster could not be drawn.');
    }
  }, [assets, config, times, date, theme, pattern]);

  const changeMode = (next: ThemeMode) => {
    setChosenMode(next);
    setThemeId(null);
  };

  const download = () => {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) {
        setError('The PNG could not be saved. Try again.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = posterFileName(date, theme);
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, 'image/png');
  };

  const caption = config && times && times.date === date ? buildCaption(config.caption, date, times.map) : null;
  const today = date ? getColomboNow().dateStr : '';
  const tomorrow = today ? getTomorrowDateStr(today) : '';

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-fd-border bg-fd-card">
        <canvas
          ref={canvasRef}
          width={POSTER_SIZE}
          height={POSTER_SIZE}
          role="img"
          aria-label={date ? `Prayer times poster for ${formatLongDate(date)}` : 'Prayer times poster'}
          className={`h-full w-full ${ready ? '' : 'invisible'}`}
        />
        {!ready && (
          <p role={error ? 'alert' : 'status'} className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-fd-muted-foreground">
            {error ?? 'Making the poster…'}
          </p>
        )}
      </div>

      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold">Daily poster</h1>
          <p className="mt-1 text-sm text-fd-muted-foreground">{date ? formatLongDate(date) : ' '}</p>
        </div>

        <button
          type="button"
          onClick={download}
          disabled={!ready}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-fd-primary px-4 py-3 font-medium text-fd-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          Download PNG
        </button>
        <ShareButton canvas={canvasRef.current} fileName={date ? posterFileName(date, theme) : 'poster.png'} caption={caption} disabled={!ready} highlight={fromReminder} />
        <CopyCaption text={caption} />

        {ready && error && (
          <p role="alert" className="text-sm text-fd-muted-foreground">
            {error}
          </p>
        )}

        <section className="space-y-2">
          <h2 className="text-sm font-medium">Date</h2>
          <div className="flex flex-wrap gap-2">
            <Choice active={!!date && date === today} onClick={() => setDate(today)}>
              Today
            </Choice>
            <Choice active={!!date && date === tomorrow} onClick={() => setDate(tomorrow)}>
              Tomorrow
            </Choice>
            <input
              type="date"
              aria-label="Poster date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="rounded-lg border border-fd-border bg-transparent px-3 py-2 text-sm"
            />
          </div>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-medium">Colour</h2>
          <div className="flex flex-wrap gap-2">
            <Choice active={!themeId && mode === 'sequence'} onClick={() => changeMode('sequence')}>
              Daily sequence
            </Choice>
            <Choice active={!themeId && mode === 'random'} onClick={() => changeMode('random')}>
              Random
            </Choice>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {themes.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.name}
                aria-label={t.name}
                aria-pressed={theme.id === t.id}
                onClick={() => setThemeId(t.id)}
                style={{ backgroundColor: t.swatch }}
                className={`h-9 w-9 rounded-full ring-offset-2 ring-offset-fd-background ${theme.id === t.id ? 'ring-2 ring-fd-foreground' : ''}`}
              />
            ))}
          </div>
        </section>

        {active.layers.some((l) => l.type === 'pattern' && l.visible) && (
          <section className="space-y-2">
            <h2 className="text-sm font-medium">Pattern</h2>
            <div className="flex flex-wrap gap-2">
              <Choice active={!patternId} onClick={() => setPatternId(null)}>
                Automatic
              </Choice>
              {POSTER_PATTERNS.filter((p) => p.id === 'none' || active.patterns.includes(p.id)).map((p) => (
                <Choice key={p.id} active={patternId === p.id} onClick={() => setPatternId(p.id)}>
                  {p.name}
                </Choice>
              ))}
            </div>
          </section>
        )}
        <Reminders />
      </div>
    </div>
  );
}
