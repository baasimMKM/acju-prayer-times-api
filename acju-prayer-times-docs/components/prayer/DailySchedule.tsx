'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Check, Copy, FileText } from 'lucide-react';
import {
  formatCountdown,
  formatDailyPrayerTimesText,
  formatLongDate,
  formatTimeDisplay,
  getNextPrayer,
  getTomorrowDateStr,
  parseTimeToSeconds,
  PRAYER_META,
  type ColomboClock,
  type DailyPrayerResponse,
  type TimeFormat,
} from '@/lib/prayer-times';

interface DailyScheduleProps {
  daily: DailyPrayerResponse | null;
  tomorrowDaily: DailyPrayerResponse | null;
  tomorrowLoading: boolean;
  loading: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  clock: ColomboClock;
  timeFormat: TimeFormat;
  onOpenMonthly: () => void;
  onRetry: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function DailySchedule({
  daily,
  tomorrowDaily,
  tomorrowLoading,
  loading,
  errorCode,
  errorMessage,
  clock,
  timeFormat,
  onOpenMonthly,
  onRetry,
}: DailyScheduleProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
            {errorMessage || 'Prayer times could not be retrieved for this date.'}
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

  const { location, prayer_times: prayerTimes, date } = daily.data;
  const source = daily.meta?.source;
  const expectedTomorrowDate = getTomorrowDateStr(date);
  const validTomorrow = tomorrowDaily?.data.date === expectedTomorrowDate ? tomorrowDaily : null;
  const nextPrayer = date === clock.dateStr ? getNextPrayer(prayerTimes, clock, validTomorrow?.data.prayer_times) : null;
  const ishaSecs = parseTimeToSeconds(prayerTimes.isha);
  const isAfterIsha = date === clock.dateStr && ishaSecs !== null && clock.totalSeconds >= ishaSecs;

  const handleCopy = async () => {
    const text = formatDailyPrayerTimesText({
      locationName: location.name,
      date,
      prayerTimes,
      timeFormat,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok) return;

    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  return (
    <div className="space-y-5">
      {/* Next Prayer Banner */}
      {nextPrayer ? (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.06] px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                {nextPrayer.isTomorrow
                  ? `Today’s prayers complete · Tomorrow (${formatLongDate(expectedTomorrowDate)})`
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
            <div className="text-xs text-fd-muted-foreground">Time remaining (Sri Lanka)</div>
            <div className="text-2xl sm:text-3xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {formatCountdown(nextPrayer.secondsRemaining)}
            </div>
          </div>
        </div>
      ) : isAfterIsha ? (
        <div className="rounded-xl border border-fd-border bg-fd-card px-5 py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-sm font-medium text-fd-foreground">Today’s prayers complete</span>
          <span className="text-xs sm:text-sm text-fd-muted-foreground">
            {tomorrowLoading
              ? 'Loading tomorrow’s Fajr time...'
              : 'Tomorrow’s Fajr schedule is not yet available.'}
          </span>
        </div>
      ) : null}

      {/* Schedule Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs sm:text-sm text-fd-muted-foreground">
          Timings for {formatLongDate(date)}
        </span>

        <button
          type="button"
          onClick={handleCopy}
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors no-print ${
            copied
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-fd-border bg-fd-card hover:bg-fd-secondary text-fd-foreground'
          }`}
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy day times'}</span>
        </button>
      </div>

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

      {/* Monthly PDF Link */}
      {source?.document?.file_url && (
        <div className="flex justify-end pt-1 text-xs text-fd-muted-foreground no-print">
          <a
            href={source.document.file_url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-fd-foreground hover:underline inline-flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-fd-muted-foreground" />
            <span>Monthly timetable PDF</span>
          </a>
        </div>
      )}
    </div>
  );
}
