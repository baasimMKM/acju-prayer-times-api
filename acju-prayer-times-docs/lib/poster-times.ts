import type { PrayerKey, PrayerTimesMap } from '@/lib/prayer-times';

const KEYS: readonly PrayerKey[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
export type YearTimes = Record<string, PrayerTimesMap>;

export function daysInYear(year: number) {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
}

const iso = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
    ? t.toISOString().slice(0, 10)
    : null;
};

function to24(raw: string, key: PrayerKey): string | null {
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?\s*(am|pm)?$/i.exec(raw.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  const half = m[3]?.toLowerCase();
  if (half) h = (h % 12) + (half === 'pm' ? 12 : 0);
  // ACJU prints afternoon times without "pm".
  else if ((key === 'dhuhr' && h < 3) || (['asr', 'maghrib', 'isha'].includes(key) && h < 12)) h += 12;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Null when a day's times are complete and in order, otherwise what is wrong. */
export function dayProblem(times: Partial<PrayerTimesMap>): string | null {
  let last = '';
  for (const key of KEYS) {
    const t = times[key];
    if (!t || !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return `${key} is missing or not a time`;
    if (t <= last) return `${key} (${t}) is not after the time before it`;
    last = t;
  }
  return null;
}

/** Reads a timetable pasted from a spreadsheet or saved as CSV. Throws a message an admin can act on. */
export function parseTimetable(text: string): { year: string; times: YearTimes } {
  const rows = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => l.split(l.includes('\t') ? '\t' : l.includes(';') ? ';' : ',').map((c) => c.trim().replace(/^"|"$/g, '')));
  if (rows.length < 2) throw new Error('The file is empty.');

  const head = rows[0].map((h) => h.toLowerCase());
  const alias: Record<string, string[]> = {
    dhuhr: ['dhuhr', 'luhar', 'zuhr', 'duhr', 'thuhr'],
    fajr: ['fajr', 'subah', 'subh'],
    isha: ['isha', 'ishaa'],
  };
  const column = (name: string) => head.findIndex((h) => (alias[name] ?? [name]).includes(h));
  const missing = ['date', ...KEYS].filter((k) => column(k) < 0);
  if (missing.length) throw new Error(`The first row must name the columns. Missing: ${missing.join(', ')}.`);

  const dates = rows.slice(1).map((r) => r[column('date')]);
  const slashed = dates.map((v) => /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v)).filter((m) => m !== null);
  const dayFirst = slashed.some((m) => Number(m[1]) > 12);
  const monthFirst = slashed.some((m) => Number(m[2]) > 12);
  if (slashed.length && dayFirst === monthFirst)
    throw new Error('The dates could be read two ways. Write them as 2027-01-31.');

  const times: YearTimes = {};
  rows.slice(1).forEach((row, i) => {
    const raw = dates[i];
    const y = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(raw);
    const s = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
    const date = y
      ? iso(+y[1], +y[2], +y[3])
      : s
        ? dayFirst
          ? iso(+s[3], +s[2], +s[1])
          : iso(+s[3], +s[1], +s[2])
        : null;
    if (!date) throw new Error(`Row ${i + 2}: "${raw}" is not a date. Write it as 2027-01-31.`);
    if (times[date]) throw new Error(`Row ${i + 2}: ${date} appears twice.`);
    const day = {} as PrayerTimesMap;
    for (const key of KEYS) day[key] = to24(row[column(key)] ?? '', key) ?? '';
    const problem = dayProblem(day);
    if (problem) throw new Error(`Row ${i + 2} (${date}): ${problem}.`);
    times[date] = day;
  });

  const years = [...new Set(Object.keys(times).map((d) => d.slice(0, 4)))];
  if (years.length !== 1) throw new Error(`Upload one year at a time. This file has ${years.join(' and ')}.`);
  return { year: years[0], times };
}

/** Server-side check of an uploaded year. Returns clean data or null. */
export function validateYear(input: unknown): { year: string; times: YearTimes } | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const entries = Object.entries(input as YearTimes);
  if (!entries.length || entries.length > 366) return null;
  const year = entries[0][0].slice(0, 4);
  if (!/^20\d\d$/.test(year)) return null;
  const times: YearTimes = {};
  for (const [date, day] of entries) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
    if (!m || m[1] !== year || iso(+m[1], +m[2], +m[3]) !== date) return null;
    if (!day || typeof day !== 'object' || dayProblem(day)) return null;
    times[date] = Object.fromEntries(KEYS.map((k) => [k, day[k]])) as PrayerTimesMap;
  }
  return { year, times };
}

export function toCsv(times: YearTimes): string {
  return [
    ['date', ...KEYS].join(','),
    ...Object.entries(times).map(([d, t]) => [d, ...KEYS.map((k) => t[k])].join(',')),
  ].join('\n');
}
