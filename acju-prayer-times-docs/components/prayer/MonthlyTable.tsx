'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Copy, FileText, Printer } from 'lucide-react';
import {
  copyTextToClipboard,
  formatDailyPrayerTimesText,
  formatMonthDayParts,
  formatTimeDisplay,
  MONTH_NAMES,
  PRAYER_META,
  type MonthlyDay,
  type MonthlyPrayerResponse,
  type TimeFormat,
} from '@/lib/prayer-times';

interface MonthlyTableProps {
  monthData: MonthlyPrayerResponse | null;
  loading: boolean;
  errorMessage: string | null;
  year: number;
  month: number;
  availableYears: number[];
  todayDateStr: string;
  todayYear: number;
  todayMonth: number;
  timeFormat: TimeFormat;
  onChangeYearMonth: (year: number, month: number) => void;
  onRetry: () => void;
}

export function MonthlyTable({
  monthData,
  loading,
  errorMessage,
  year,
  month,
  availableYears,
  todayDateStr,
  todayYear,
  todayMonth,
  timeFormat,
  onChangeYearMonth,
  onRetry,
}: MonthlyTableProps) {
  const minYear = availableYears[0] ?? year;
  const maxYear = availableYears[availableYears.length - 1] ?? year;
  const canGoPrev = year > minYear || month > 1;
  const canGoNext = year < maxYear || month < 12;
  const isCurrentMonth = year === todayYear && month === todayMonth;

  const handleStepMonth = (delta: -1 | 1) => {
    let nextMonth = month + delta;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (nextYear < minYear || nextYear > maxYear) return;
    onChangeYearMonth(nextYear, nextMonth);
  };

  const [copiedDate, setCopiedDate] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const days = monthData?.data.days || [];
  const source = monthData?.meta?.source;

  const handleCopyRow = async (row: MonthlyDay) => {
    const locationName = monthData?.data.location.name || '';
    const text = formatDailyPrayerTimesText({
      locationName,
      date: row.date,
      prayerTimes: row.prayer_times,
      timeFormat,
    });
    const ok = await copyTextToClipboard(text);
    if (!ok) return;

    setCopiedDate(row.date);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedDate(null);
    }, 2000);
  };

  return (
    <div className="space-y-4">
      {/* Month Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleStepMonth(-1)}
            disabled={!canGoPrev || loading}
            aria-label="Previous month"
            className="p-2 rounded-lg border border-fd-border bg-fd-card hover:bg-fd-secondary disabled:opacity-40 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <select
            aria-label="Select month"
            value={month}
            onChange={(e) => onChangeYearMonth(year, Number(e.target.value))}
            className="px-3 py-2 rounded-lg border border-fd-border bg-fd-card text-sm font-medium text-fd-foreground focus:outline-none focus:ring-2 focus:ring-fd-ring"
          >
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={idx + 1}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Select year"
            value={year}
            onChange={(e) => onChangeYearMonth(Number(e.target.value), month)}
            className="px-3 py-2 rounded-lg border border-fd-border bg-fd-card text-sm font-medium text-fd-foreground focus:outline-none focus:ring-2 focus:ring-fd-ring"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => handleStepMonth(1)}
            disabled={!canGoNext || loading}
            aria-label="Next month"
            className="p-2 rounded-lg border border-fd-border bg-fd-card hover:bg-fd-secondary disabled:opacity-40 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {!isCurrentMonth && availableYears.includes(todayYear) && (
            <button
              type="button"
              onClick={() => onChangeYearMonth(todayYear, todayMonth)}
              className="px-3 py-2 rounded-lg border border-fd-border bg-fd-secondary hover:bg-fd-accent text-xs font-medium text-fd-foreground transition-colors"
            >
              Current month
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-fd-border bg-fd-card hover:bg-fd-secondary text-xs font-medium text-fd-foreground transition-colors"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Print timetable</span>
        </button>
      </div>

      {/* Printable Title Header */}
      <div className="hidden print:block pb-2">
        <h2 className="text-lg font-semibold">
          {monthData?.data.location.name} — {MONTH_NAMES[month - 1]} {year}
        </h2>
      </div>

      {/* Table or State */}
      {loading && days.length === 0 ? (
        <div className="h-96 rounded-xl border border-fd-border bg-fd-card animate-pulse" />
      ) : errorMessage ? (
        <div className="rounded-xl border border-fd-border bg-fd-card p-6 sm:p-8 space-y-3">
          <p className="text-sm text-fd-foreground font-medium">
            No timetable data found for {MONTH_NAMES[month - 1]} {year}.
          </p>
          <p className="text-xs text-fd-muted-foreground">{errorMessage}</p>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center px-3.5 py-1.5 rounded-lg border border-fd-border bg-fd-secondary text-xs font-medium text-fd-foreground hover:bg-fd-accent"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-fd-border bg-fd-card overflow-hidden">
          <div className="overflow-x-auto max-h-[680px]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 z-20 bg-fd-secondary border-b border-fd-border text-left">
                <tr>
                  <th className="sticky left-0 z-20 bg-fd-secondary px-4 py-3 font-medium text-fd-foreground whitespace-nowrap border-r border-fd-border/60">
                    Date
                  </th>
                  <th className="px-3 py-3 font-medium text-fd-muted-foreground whitespace-nowrap">
                    Day
                  </th>
                  {PRAYER_META.map((item) => (
                    <th
                      key={item.key}
                      className={`px-4 py-3 font-medium whitespace-nowrap ${
                        item.isObligatory ? 'text-fd-foreground' : 'text-fd-muted-foreground'
                      }`}
                    >
                      {item.label}
                    </th>
                  ))}
                  <th className="px-3 py-3 text-right font-medium text-fd-muted-foreground whitespace-nowrap no-print">
                    Copy
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-fd-border">
                {days.map((row) => {
                  const isToday = row.date === todayDateStr;
                  const { dayNum, weekday, isFriday } = formatMonthDayParts(row.date);

                  return (
                    <tr
                      key={row.date}
                      className={
                        isToday
                          ? 'bg-emerald-500/[0.10] font-medium'
                          : isFriday
                            ? 'bg-fd-muted/35 hover:bg-fd-secondary/50'
                            : 'hover:bg-fd-secondary/40'
                      }
                    >
                      <td
                        className={`sticky left-0 z-10 px-4 py-2.5 whitespace-nowrap border-r border-fd-border/60 font-mono tabular-nums ${
                          isToday
                            ? 'bg-emerald-50 dark:bg-[#07261d] text-emerald-700 dark:text-emerald-300'
                            : 'bg-fd-card text-fd-foreground'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span>{dayNum}</span>
                          {isToday && (
                            <span className="font-sans text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                              Today
                            </span>
                          )}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 whitespace-nowrap ${
                          isToday
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : isFriday
                              ? 'text-fd-foreground font-medium'
                              : 'text-fd-muted-foreground'
                        }`}
                      >
                        {weekday}
                      </td>
                      {PRAYER_META.map((item) => (
                        <td
                          key={item.key}
                          className={`px-4 py-2.5 font-mono tabular-nums whitespace-nowrap ${
                            isToday
                              ? 'text-fd-foreground'
                              : item.isObligatory
                                ? 'text-fd-foreground'
                                : 'text-fd-muted-foreground'
                          }`}
                        >
                          {formatTimeDisplay(row.prayer_times[item.key], timeFormat)}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right whitespace-nowrap no-print">
                        <button
                          type="button"
                          onClick={() => handleCopyRow(row)}
                          aria-label={`Copy prayer times for ${row.date}`}
                          title={copiedDate === row.date ? 'Copied' : 'Copy day times'}
                          className={`inline-flex items-center justify-center p-1.5 rounded-md border transition-colors ${
                            copiedDate === row.date
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'border-transparent text-fd-muted-foreground hover:text-fd-foreground hover:bg-fd-secondary hover:border-fd-border'
                          }`}
                        >
                          {copiedDate === row.date ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Footer PDF link */}
      {source && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs text-fd-muted-foreground">
          <span>
            Showing {days.length} days for {MONTH_NAMES[month - 1]} {year}
          </span>

          {source.document?.file_url && (
            <a
              href={source.document.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-fd-foreground hover:underline inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-fd-muted-foreground" />
              <span>{source.document.file_name || 'Monthly timetable PDF'}</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
