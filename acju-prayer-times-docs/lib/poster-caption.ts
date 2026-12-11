// Kept here, not imported, because poster-config imports this file.
const SLOT_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** What staff copy with the poster. Words in curly brackets are filled in for the day. */
export const DEFAULT_CAPTION = `🕌 DAILY SALAH TIMINGS
Majlis-Ul-Islam — University of Moratuwa

📅 {weekday}, {date}
🌙 {hijri}

\`\`\`
PRAYER       TIME
──────────────────────
Fajr         {fajr}
Sunrise      {sunrise}
Dhuhr        {dhuhr}
Asr          {asr}
Maghrib      {maghrib}
Isha         {isha}
\`\`\`

📍 PRAYER VENUES
Campus Prayer Room
Architecture Faculty premises (between Exam Halls 1 & 2)

Nearby Masjids
• Deeniya Jummah Mosque (4.1 km)
• Ratmalana Jummah Masjid (4.8 km)`;

export const CAPTION_WORDS = ['weekday', 'date', 'hijri', ...SLOT_KEYS] as const;

export interface CaptionConfig {
  template: string;
  /** Days to add to the Umm al-Qura Hijri date, to follow the local moon sighting. */
  hijriOffset: number;
}

export const DEFAULT_CAPTION_CONFIG: CaptionConfig = { template: DEFAULT_CAPTION, hijriOffset: 0 };

/** 15:27 → 03:27 PM */
export function captionTime(time: string | undefined): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? '');
  if (!m) return '--:--';
  const h = Number(m[1]);
  return `${String(h % 12 || 12).padStart(2, '0')}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`;
}

/** 2026-12-11 → 2 Rajab 1448 AH, by the Umm al-Qura calendar, moved by offset days. */
export function hijriDate(date: string, offset = 0): string {
  const [y, mo, d] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y, mo - 1, d + offset, 12));
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatToParts(at);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('day')} ${get('month')} ${get('year')} AH`;
  } catch {
    return '';
  }
}

export function buildCaption(caption: CaptionConfig, date: string, times: Partial<Record<string, string>>): string {
  const [y, mo, d] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y, mo - 1, d, 12));
  const values: Record<string, string> = {
    weekday: at.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }),
    date: at.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    hijri: hijriDate(date, caption.hijriOffset),
  };
  for (const k of SLOT_KEYS) values[k] = captionTime(times[k]);
  return caption.template.replace(/\{(\w+)\}/g, (all, word: string) => values[word.toLowerCase()] ?? all);
}

export function readCaption(input: unknown): CaptionConfig {
  const c = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const template = typeof c.template === 'string' && c.template.trim() ? c.template.replace(/\r\n/g, '\n').slice(0, 3000) : DEFAULT_CAPTION;
  const offset = Number(c.hijriOffset);
  return { template, hijriOffset: Number.isFinite(offset) ? Math.max(-3, Math.min(3, Math.round(offset))) : 0 };
}
