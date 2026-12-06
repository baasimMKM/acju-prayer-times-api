export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type TimeFormat = '12h' | '24h';
export type ViewMode = 'daily' | 'monthly';

export type PrayerTimesMap = Record<PrayerKey, string>;

export interface LocationItem {
  id: number;
  slug: string;
  name: string;
  districts?: string | null;
}

export interface ResolutionMeta {
  method: string;
  district: string;
  ds_division: string | null;
  confidence: string;
}

export interface SourceDocumentMeta {
  file_url?: string | null;
  file_name?: string | null;
}

export interface SourceMeta {
  name: string;
  abbreviation: string;
  url: string;
  document?: SourceDocumentMeta;
}

export interface DailyPrayerResponse {
  data: {
    location: LocationItem & { resolution?: ResolutionMeta };
    date: string;
    prayer_times: PrayerTimesMap;
  };
  meta: {
    source: SourceMeta;
  };
}

export interface MonthlyDay {
  date: string;
  prayer_times: PrayerTimesMap;
}

export interface MonthlyPrayerResponse {
  data: {
    location: LocationItem;
    days: MonthlyDay[];
  };
  meta: {
    location: string;
    year: number;
    month: number;
    count: number;
    source: SourceMeta;
  };
}

export interface ApiErrorResponse {
  error?: {
    code?: string;
    message?: string;
  };
}

export const COLOMBO_TIMEZONE = 'Asia/Colombo';
export const DEFAULT_LOCATION_SLUG = 'colombo-gampaha-kalutara';
export const STORAGE_LOCATION_KEY = 'salahsl.location';
export const STORAGE_TIME_FORMAT_KEY = 'salahsl.timeFormat';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const PRAYER_META: ReadonlyArray<{
  key: PrayerKey;
  label: string;
  subtitle: string;
  isObligatory: boolean;
}> = [
  { key: 'fajr', label: 'Fajr', subtitle: 'Dawn prayer', isObligatory: true },
  { key: 'sunrise', label: 'Sunrise', subtitle: 'Fajr window ends', isObligatory: false },
  { key: 'dhuhr', label: 'Dhuhr', subtitle: 'Midday prayer', isObligatory: true },
  { key: 'asr', label: 'Asr', subtitle: 'Afternoon prayer', isObligatory: true },
  { key: 'maghrib', label: 'Maghrib', subtitle: 'Sunset prayer', isObligatory: true },
  { key: 'isha', label: 'Isha', subtitle: 'Night prayer', isObligatory: true },
];

/**
 * Normalizes API base URL across client (same-origin `/api/v1`) and server contexts,
 * resolving past inconsistencies where NEXT_PUBLIC_API_BASE_URL could be set with or without `/api/v1`.
 */
export function getApiV1BaseUrl(): string {
  if (typeof window !== 'undefined') {
    return '/api/v1';
  }

  if (!process.env.VERCEL && !process.env.NEXT_PUBLIC_API_BASE_URL) {
    return `http://127.0.0.1:${process.env.PORT || 3000}/api/v1`;
  }

  const configured =
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : 'https://salahsl.vercel.app');

  const trimmed = configured.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export function getApiOriginBaseUrl(): string {
  return getApiV1BaseUrl().replace(/\/api\/v1$/, '');
}

export interface ColomboClock {
  year: number;
  month: number;
  day: number;
  dateStr: string;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
  formattedTime: string;
}

export function getColomboNow(now: Date = new Date()): ColomboClock {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hours = Number(map.hour === '24' ? '0' : map.hour);
  const minutes = Number(map.minute);
  const seconds = Number(map.second);

  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${year}-${pad(month)}-${pad(day)}`;

  return {
    year,
    month,
    day,
    dateStr,
    hours,
    minutes,
    seconds,
    totalSeconds: hours * 3600 + minutes * 60 + seconds,
    formattedTime: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`,
  };
}

export function formatTimeDisplay(hhmm: string, format: TimeFormat): string {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm;
  if (format === '24h') return hhmm;

  const [hStr, mStr] = hhmm.split(':');
  const hour24 = Number(hStr);
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${mStr} ${period}`;
}

export function formatClockDisplay(clock: ColomboClock, format: TimeFormat): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (format === '24h') {
    return `${pad(clock.hours)}:${pad(clock.minutes)}:${pad(clock.seconds)}`;
  }
  const period = clock.hours >= 12 ? 'PM' : 'AM';
  const hour12 = clock.hours % 12 || 12;
  return `${hour12}:${pad(clock.minutes)}:${pad(clock.seconds)} ${period}`;
}

export function formatLongDate(dateStr: string): string {
  const date = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatMonthDayParts(dateStr: string): { dayNum: string; weekday: string; isFriday: boolean } {
  const date = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return { dayNum: dateStr, weekday: '', isFriday: false };
  }
  const dayNum = String(date.getUTCDate()).padStart(2, '0');
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(date);
  return {
    dayNum,
    weekday,
    isFriday: date.getUTCDay() === 5,
  };
}

export function parseTimeToSeconds(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 3600 + m * 60;
}

export function getTomorrowDateStr(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  dt.setUTCDate(dt.getUTCDate() + 1);
  return dt.toISOString().slice(0, 10);
}

export interface NextPrayerState {
  key: PrayerKey;
  label: string;
  isObligatory: boolean;
  time: string;
  secondsRemaining: number;
  isTomorrow: boolean;
}

export function getNextPrayer(
  prayerTimes: PrayerTimesMap,
  clock: ColomboClock,
  tomorrowPrayerTimes?: PrayerTimesMap | null,
): NextPrayerState | null {
  for (const item of PRAYER_META) {
    const secs = parseTimeToSeconds(prayerTimes[item.key]);
    if (secs !== null && secs > clock.totalSeconds) {
      return {
        key: item.key,
        label: item.label,
        isObligatory: item.isObligatory,
        time: prayerTimes[item.key],
        secondsRemaining: secs - clock.totalSeconds,
        isTomorrow: false,
      };
    }
  }

  if (!tomorrowPrayerTimes?.fajr) return null;
  const fajrSecs = parseTimeToSeconds(tomorrowPrayerTimes.fajr);
  if (fajrSecs === null) return null;

  return {
    key: 'fajr',
    label: 'Fajr',
    isObligatory: true,
    time: tomorrowPrayerTimes.fajr,
    secondsRemaining: 86400 - clock.totalSeconds + fajrSecs,
    isTomorrow: true,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${minutes}m ${pad(seconds)}s`;
}

export function formatDailyPrayerTimesText({
  locationName,
  date,
  prayerTimes,
  timeFormat,
}: {
  locationName: string;
  date: string;
  prayerTimes: PrayerTimesMap;
  timeFormat: TimeFormat;
}): string {
  const lines = PRAYER_META.map(
    (item) => `${item.label}: ${formatTimeDisplay(prayerTimes[item.key], timeFormat)}`,
  );

  return [`Prayer Times - ${locationName}`, formatLongDate(date), '', ...lines].join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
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
