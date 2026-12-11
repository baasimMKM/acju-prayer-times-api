// Kept here, not imported, because poster-config imports this file.
const SLOT_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** What staff copy with the poster. Words in curly brackets are filled in for the day. */
export const DEFAULT_CAPTION = `🕰️ 𝗗𝗔𝗜𝗟𝗬 𝗦𝗔𝗟𝗔𝗛 & 𝗖𝗔𝗠𝗣𝗨𝗦 𝗜𝗤𝗔𝗠𝗔𝗛

🗓️ {weekday}, {date}
🌙 {hijri}

☀️ 𝗦𝘂𝗻𝗿𝗶𝘀𝗲 — {sunrise}

𝗣𝗥𝗔𝗬𝗘𝗥          𝗔𝗗𝗛𝗔𝗡
🔰𝗙𝗮𝗷𝗿               {fajr}
🔰𝗗𝗵𝘂𝗵𝗿          {dhuhr}
🔰𝗔𝘀𝗿                 {asr}
🔰𝗠𝗮𝗴𝗵𝗿𝗶𝗯   {maghrib}
🔰𝗜𝘀𝗵𝗮              {isha}

📍𝗣𝗥𝗔𝗬𝗘𝗥 𝗩𝗘𝗡𝗨𝗘𝗦

🕌 𝗖𝗮𝗺𝗽𝘂𝘀 𝗣𝗿𝗮𝘆𝗲𝗿 𝗥𝗼𝗼𝗺
Architecture Faculty premises, between Exam Halls 1 & 2

🕌 𝗡𝗲𝗮𝗿𝗯𝘆 𝗠𝗼𝘀𝗾𝘂𝗲𝘀
● Deeniya Jummah Mosque (4.1 km)
● Ratmalana Jummah Masjid (4.8 km)

𝗠𝗔𝗝𝗟𝗜𝗦-𝗨𝗟-𝗜𝗦𝗟𝗔𝗠
— 𝗨𝗡𝗜𝗩𝗘𝗥𝗦𝗜𝗧𝗬 𝗢𝗙 𝗠𝗢𝗥𝗔𝗧𝗨𝗪𝗔 —`;

/** Earlier built-in captions (thin spaces line up the names in most apps),  replaced by the current one if an admin saved them unchanged. */
const OLD_DEFAULTS = [`🕰️ 𝗗𝗔𝗜𝗟𝗬 𝗦𝗔𝗟𝗔𝗛 & 𝗖𝗔𝗠𝗣𝗨𝗦 𝗜𝗤𝗔𝗠𝗔𝗛

🗓️ {weekday}, {date}
🌙 {hijri}

☀️ 𝗦𝘂𝗻𝗿𝗶𝘀𝗲  {sunrise}

🕋 𝗔𝗗𝗛𝗔𝗡 𝗧𝗜𝗠𝗘𝗦
🔰 {fajr}   𝗙𝗮𝗷𝗿
🔰 {dhuhr}   𝗗𝗵𝘂𝗵𝗿
🔰 {asr}   𝗔𝘀𝗿
🔰 {maghrib}   𝗠𝗮𝗴𝗵𝗿𝗶𝗯
🔰 {isha}   𝗜𝘀𝗵𝗮

📍𝗣𝗥𝗔𝗬𝗘𝗥 𝗩𝗘𝗡𝗨𝗘𝗦

🕌 𝗖𝗮𝗺𝗽𝘂𝘀 𝗣𝗿𝗮𝘆𝗲𝗿 𝗥𝗼𝗼𝗺
Architecture Faculty premises, between Exam Halls 1 & 2

🕌 𝗡𝗲𝗮𝗿𝗯𝘆 𝗠𝗼𝘀𝗾𝘂𝗲𝘀
● Deeniya Jummah Mosque (4.1 km)
● Ratmalana Jummah Masjid (4.8 km)

𝗠𝗔𝗝𝗟𝗜𝗦-𝗨𝗟-𝗜𝗦𝗟𝗔𝗠
— 𝗨𝗡𝗜𝗩𝗘𝗥𝗦𝗜𝗧𝗬 𝗢𝗙 𝗠𝗢𝗥𝗔𝗧𝗨𝗪𝗔 —`, `🕰️ 𝗗𝗔𝗜𝗟𝗬 𝗦𝗔𝗟𝗔𝗛 & 𝗖𝗔𝗠𝗣𝗨𝗦 𝗜𝗤𝗔𝗠𝗔𝗛

🗓️ {weekday}, {date}
🌙 {hijri}

☀️ 𝗦𝘂𝗻𝗿𝗶𝘀𝗲 — {sunrise}

𝗣𝗥𝗔𝗬𝗘𝗥           𝗔𝗗𝗛𝗔𝗡
🔰𝗙𝗮𝗷𝗿             {fajr}
🔰𝗗𝗵𝘂𝗵𝗿       {dhuhr}
🔰𝗔𝘀𝗿               {asr}
🔰𝗠𝗮𝗴𝗵𝗿𝗶𝗯    {maghrib}
🔰𝗜𝘀𝗵𝗮             {isha}

📍𝗣𝗥𝗔𝗬𝗘𝗥 𝗩𝗘𝗡𝗨𝗘𝗦

🕌 𝗖𝗮𝗺𝗽𝘂𝘀 𝗣𝗿𝗮𝘆𝗲𝗿 𝗥𝗼𝗼𝗺
Architecture Faculty premises, between Exam Halls 1 & 2

🕌 𝗡𝗲𝗮𝗿𝗯𝘆 𝗠𝗼𝘀𝗾𝘂𝗲𝘀
● Deeniya Jummah Mosque (4.1 km)
● Ratmalana Jummah Masjid (4.8 km)

𝗠𝗔𝗝𝗟𝗜𝗦-𝗨𝗟-𝗜𝗦𝗟𝗔𝗠
— 𝗨𝗡𝗜𝗩𝗘𝗥𝗦𝗜𝗧𝗬 𝗢𝗙 𝗠𝗢𝗥𝗔𝗧𝗨𝗪𝗔 —`];

export const CAPTION_WORDS = ['weekday', 'date', 'hijri', ...SLOT_KEYS] as const;

export interface CaptionConfig {
  template: string;
  /** Days to add to the Umm al-Qura Hijri date, to follow the local moon sighting. */
  hijriOffset: number;
}

export const DEFAULT_CAPTION_CONFIG: CaptionConfig = { template: DEFAULT_CAPTION, hijriOffset: 0 };

/** 15:27 → 03:27 PM. The zero keeps every time the same width, so the names line up. */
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
  return { template: OLD_DEFAULTS.includes(template) ? DEFAULT_CAPTION : template, hijriOffset: Number.isFinite(offset) ? Math.max(-3, Math.min(3, Math.round(offset))) : 0 };
}
