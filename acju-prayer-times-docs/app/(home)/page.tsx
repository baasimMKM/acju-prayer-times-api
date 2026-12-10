import { headers } from 'next/headers';
import Link from 'next/link';
import { siteUrl } from '@/lib/shared';
import { SiteCredits } from '@/components/SiteCredits';
import { PrayerTimesApp } from '@/components/PrayerTimesApp';
import {
  DEFAULT_LOCATION_SLUG,
  getApiV1BaseUrl,
  getColomboNow,
  getTomorrowDateStr,
  parseTimeToSeconds,
  type DailyPrayerResponse,
  type LocationItem,
  type MonthlyPrayerResponse,
  type ViewMode,
} from '@/lib/prayer-times';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{
    location?: string;
    view?: string;
    month?: string;
  }>;
}

async function resolveServerApiV1BaseUrl(): Promise<string> {
  if (!process.env.VERCEL && !process.env.NEXT_PUBLIC_API_BASE_URL) {
    try {
      const hdrs = await headers();
      const host = hdrs.get('host');
      if (host) {
        const proto = hdrs.get('x-forwarded-proto') || 'http';
        return `${proto}://${host}/api/v1`;
      }
    } catch {}
  }
  return getApiV1BaseUrl();
}

async function safeFetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function parseInitialYearMonth(
  monthParam: string | undefined,
  fallbackYear: number,
  fallbackMonth: number,
): { year: number; month: number } {
  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [y, m] = monthParam.split('-').map(Number);
    if (y >= 2020 && y <= 2100 && m >= 1 && m <= 12) {
      return { year: y, month: m };
    }
  }
  return { year: fallbackYear, month: fallbackMonth };
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const clock = getColomboNow();

  const initialLocationSlug =
    params.location && /^[a-z0-9-]+$/.test(params.location)
      ? params.location
      : DEFAULT_LOCATION_SLUG;
  const initialView: ViewMode = params.view === 'monthly' ? 'monthly' : 'daily';
  const { year: initialYear, month: initialMonth } = parseInitialYearMonth(
    params.month,
    clock.year,
    clock.month,
  );

  const apiBase = await resolveServerApiV1BaseUrl();

  const [locationsRes, healthRes, dailyRes, monthlyRes] = await Promise.all([
    safeFetchJson<{ data?: LocationItem[] }>(`${apiBase}/locations`),
    safeFetchJson<{ available_years?: number[] }>(`${apiBase}/health`),
    safeFetchJson<DailyPrayerResponse>(
      `${apiBase}/prayer-times/today?location=${encodeURIComponent(initialLocationSlug)}`,
    ),
    initialView === 'monthly'
      ? safeFetchJson<MonthlyPrayerResponse>(
          `${apiBase}/prayer-times/${encodeURIComponent(initialLocationSlug)}/${initialYear}/${String(initialMonth).padStart(2, '0')}`,
        )
      : Promise.resolve(null),
  ]);

  const initialLocations = locationsRes?.data || [];
  const availableYears =
    healthRes?.available_years && healthRes.available_years.length > 0
      ? healthRes.available_years
      : [clock.year];

  let initialTomorrowDaily: DailyPrayerResponse | null = null;
  if (dailyRes && dailyRes.data.date === clock.dateStr) {
    const ishaSecs = parseTimeToSeconds(dailyRes.data.prayer_times.isha);
    if (ishaSecs !== null && clock.totalSeconds >= ishaSecs) {
      const tomorrowDate = getTomorrowDateStr(clock.dateStr);
      initialTomorrowDaily = await safeFetchJson<DailyPrayerResponse>(
        `${apiBase}/prayer-times/${encodeURIComponent(initialLocationSlug)}/${tomorrowDate}`,
      );
    }
  }

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    url: siteUrl,
    name: 'SalahSL | Sri Lanka Prayer Times',
    description:
      'Accurate Islamic prayer times for Sri Lanka sourced from ACJU, featuring GPS location detection, daily timings, and monthly tables.',
  };

  return (
    <main className="flex-1 flex flex-col min-h-screen bg-fd-background text-fd-foreground selection:bg-fd-muted">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="flex-1">
        <PrayerTimesApp
          initialLocations={initialLocations}
          initialDaily={dailyRes}
          initialTomorrowDaily={initialTomorrowDaily}
          initialMonthly={monthlyRes}
          initialClock={clock}
          initialLocationSlug={initialLocationSlug}
          initialView={initialView}
          initialYear={initialYear}
          initialMonth={initialMonth}
          availableYears={availableYears}
        />
      </div>

      <footer className="border-t border-fd-border bg-fd-card/50 py-6 px-4 text-center text-xs text-fd-muted-foreground no-print">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            Source:{' '}
            <a
              href="https://www.acju.lk/prayer-times/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-fd-foreground hover:underline"
            >
              All Ceylon Jamiyyathul Ulama
            </a>
          </span>
          <div className="flex items-center gap-4">
            <Link href="/guide" className="hover:text-fd-foreground transition-colors">
              Developer API
            </Link>
            <Link href="/docs" className="hover:text-fd-foreground transition-colors">
              Docs
            </Link>
            <Link href="/status" className="hover:text-fd-foreground transition-colors">
              Status
            </Link>
          </div>
        </div>
        <div className="mt-4">
          <SiteCredits />
        </div>
      </footer>
    </main>
  );
}
