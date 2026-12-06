'use client';

import { CalendarDays, ExternalLink, FileText } from 'lucide-react';
import {
  formatCountdown,
  formatLongDate,
  formatTimeDisplay,
  getNextPrayer,
  parseTimeToSeconds,
  PRAYER_META,
  type ColomboClock,
  type DailyPrayerResponse,
  type TimeFormat,
} from '@/lib/prayer-times';

interface DailyScheduleProps {
  daily: DailyPrayerResponse | null;
  loading: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  clock: ColomboClock;
  timeFormat: TimeFormat;
  onOpenMonthly: () => void;
  onRetry: () => void;
}

export function DailySchedule({
  daily,
  loading,
  errorCode,
  errorMessage,
  clock,
  timeFormat,
  onOpenMonthly,
  onRetry,
}: DailyScheduleProps) {
  if (loading && !daily) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-xl border border-fd-border bg-fd-card animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl border border-fd-border bg-fd-card animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (errorCode || !daily) {
    const isUnavailable = errorCode === 'DATA_NOT_AVAILABLE';
    return (
      <div className="rounded-xl border border-fd-border bg-fd-card p-6 sm:p-8 space-y-4">
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-fd-foreground">
            {isUnavailable ? `Schedule unavailable for ${formatLongDate(clock.dateStr)}` : 'Could not load daily times'}
          </h2>
          <p className="text-sm text-fd-muted-foreground">
            {errorMessage || 'Official ACJU prayer times could not be retrieved for this date.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {isUnavailable && (
            <button
              type="button"
              onClick={onOpenMonthly}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-fd-primary text-fd-primary-foreground text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <CalendarDays className="w-4 h-4" />
              <span>Browse monthly archive</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-fd-border bg-fd-secondary text-sm font-medium text-fd-foreground hover:bg-fd-accent transition-colors"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { prayer_times: prayerTimes, date } = daily.data;
  const source = daily.meta?.source;
  const nextPrayer = date === clock.dateStr ? getNextPrayer(prayerTimes, clock) : null;

  return (
    <div className="space-y-5">
      {/* Next Prayer Banner */}
      {nextPrayer && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.06] px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                {nextPrayer.isTomorrow
                  ? 'Today’s prayers complete · Next up tomorrow'
                  : nextPrayer.isObligatory
                    ? 'Upcoming prayer'
                    : 'Fajr window ends'}
              </span>
            </div>
            <div className="flex items-baseline gap-3">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fd-foreground">
                {nextPrayer.label}
              </h2>
              <span className="text-xl sm:text-2xl font-mono tabular-nums font-medium text-fd-foreground">
                {formatTimeDisplay(nextPrayer.time, timeFormat)}
              </span>
            </div>
          </div>

          <div className="sm:text-right space-y-0.5">
            <div className="text-xs text-fd-muted-foreground">
              {nextPrayer.isTomorrow ? 'Approximate time remaining' : 'Time remaining (Sri Lanka)'}
            </div>
            <div className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCountdown(nextPrayer.secondsRemaining)}
            </div>
          </div>
        </div>
      )}

      {/* 6 Daily Prayer Times Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {PRAYER_META.map((item) => {
          const rawTime = prayerTimes[item.key];
          const itemSecs = parseTimeToSeconds(rawTime);
          const isNext = nextPrayer && !nextPrayer.isTomorrow && nextPrayer.key === item.key;
          const isPassed =
            !isNext &&
            date === clock.dateStr &&
            itemSecs !== null &&
            itemSecs <= clock.totalSeconds;

          return (
            <div
              key={item.key}
              className={`rounded-xl border px-5 py-4 transition-colors flex items-center justify-between gap-4 ${
                isNext
                  ? 'border-emerald-500/50 bg-emerald-500/[0.08]'
                  : item.isObligatory
                    ? 'border-fd-border bg-fd-card'
                    : 'border-dashed border-fd-border bg-fd-muted/40'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-base font-semibold ${
                      isPassed ? 'text-fd-muted-foreground' : 'text-fd-foreground'
                    }`}
                  >
                    {item.label}
                  </span>
                  {isNext && (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      Next
                    </span>
                  )}
                </div>
                <p className="text-xs text-fd-muted-foreground">{item.subtitle}</p>
              </div>

              <div
                className={`text-xl sm:text-2xl font-mono tabular-nums font-semibold shrink-0 ${
                  isNext
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : isPassed
                      ? 'text-fd-muted-foreground'
                      : 'text-fd-foreground'
                }`}
              >
                {formatTimeDisplay(rawTime, timeFormat)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Attribution Footer */}
      {source && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-fd-muted-foreground">
          <span>
            Source:{' '}
            <a
              href={source.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-fd-foreground hover:underline inline-flex items-center gap-1"
            >
              <span>{source.name} ({source.abbreviation})</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </span>

          {source.document?.file_url && (
            <a
              href={source.document.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-fd-foreground hover:underline inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-fd-muted-foreground" />
              <span>Official ACJU monthly PDF</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
