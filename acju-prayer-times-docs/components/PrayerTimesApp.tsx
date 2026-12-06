'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock } from 'lucide-react';
import { LocationSelector } from '@/components/prayer/LocationSelector';
import { DailySchedule } from '@/components/prayer/DailySchedule';
import { MonthlyTable } from '@/components/prayer/MonthlyTable';
import {
  DEFAULT_LOCATION_SLUG,
  formatClockDisplay,
  formatLongDate,
  getApiV1BaseUrl,
  getColomboNow,
  getTomorrowDateStr,
  parseTimeToSeconds,
  STORAGE_LOCATION_KEY,
  STORAGE_TIME_FORMAT_KEY,
  type ApiErrorResponse,
  type ColomboClock,
  type DailyPrayerResponse,
  type LocationItem,
  type MonthlyPrayerResponse,
  type ResolutionMeta,
  type TimeFormat,
  type ViewMode,
} from '@/lib/prayer-times';

interface PrayerTimesAppProps {
  initialLocations: LocationItem[];
  initialDaily: DailyPrayerResponse | null;
  initialTomorrowDaily: DailyPrayerResponse | null;
  initialMonthly: MonthlyPrayerResponse | null;
  initialClock: ColomboClock;
  initialLocationSlug: string;
  initialView: ViewMode;
  initialYear: number;
  initialMonth: number;
  availableYears: number[];
}

export function PrayerTimesApp({
  initialLocations,
  initialDaily,
  initialTomorrowDaily,
  initialMonthly,
  initialClock,
  initialLocationSlug,
  initialView,
  initialYear,
  initialMonth,
  availableYears,
}: PrayerTimesAppProps) {
  const [locations, setLocations] = useState<LocationItem[]>(initialLocations);
  const [selectedSlug, setSelectedSlug] = useState<string>(initialLocationSlug);
  const [resolution, setResolution] = useState<ResolutionMeta | null>(null);
  const [view, setView] = useState<ViewMode>(initialView);
  const [timeFormat, setTimeFormat] = useState<TimeFormat>('12h');
  const [clock, setClock] = useState<ColomboClock>(initialClock);

  const [daily, setDaily] = useState<DailyPrayerResponse | null>(initialDaily);
  const [dailyLoading, setDailyLoading] = useState<boolean>(!initialDaily);
  const [dailyErrorCode, setDailyErrorCode] = useState<string | null>(null);
  const [dailyErrorMessage, setDailyErrorMessage] = useState<string | null>(null);
  const [tomorrowDaily, setTomorrowDaily] = useState<DailyPrayerResponse | null>(initialTomorrowDaily);
  const [tomorrowLoading, setTomorrowLoading] = useState<boolean>(false);

  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [monthly, setMonthly] = useState<MonthlyPrayerResponse | null>(initialMonthly);
  const [monthlyLoading, setMonthlyLoading] = useState<boolean>(false);
  const [monthlyError, setMonthlyError] = useState<string | null>(null);

  const [locating, setLocating] = useState<boolean>(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  const dailyAbortRef = useRef<AbortController | null>(null);
  const tomorrowAbortRef = useRef<AbortController | null>(null);
  const monthlyAbortRef = useRef<AbortController | null>(null);
  const tomorrowAttemptedKeyRef = useRef<string | null>(
    initialTomorrowDaily ? `${initialLocationSlug}:${initialTomorrowDaily.data.date}` : null,
  );

  const syncUrlParams = useCallback(
    (slug: string, nextView: ViewMode, nextYear: number, nextMonth: number) => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      params.set('location', slug);
      params.set('view', nextView);
      if (nextView === 'monthly') {
        params.set('month', `${nextYear}-${String(nextMonth).padStart(2, '0')}`);
      } else {
        params.delete('month');
      }
      const nextUrl = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', nextUrl);
    },
    [],
  );

  const fetchDailyBySlug = useCallback(async (slug: string) => {
    dailyAbortRef.current?.abort();
    const controller = new AbortController();
    dailyAbortRef.current = controller;

    setDailyLoading(true);
    setDailyErrorCode(null);
    setDailyErrorMessage(null);

    try {
      const res = await fetch(
        `${getApiV1BaseUrl()}/prayer-times/today?location=${encodeURIComponent(slug)}`,
        { signal: controller.signal },
      );
      const payload = (await res.json()) as DailyPrayerResponse & ApiErrorResponse;
      if (!res.ok) {
        setDaily(null);
        setDailyErrorCode(payload.error?.code || 'FETCH_ERROR');
        setDailyErrorMessage(payload.error?.message || 'Unable to load today’s prayer times.');
        return;
      }
      setDaily(payload);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setDaily(null);
      setDailyErrorCode('NETWORK_ERROR');
      setDailyErrorMessage('Network error while connecting to SalahSL API.');
    } finally {
      if (!controller.signal.aborted) {
        setDailyLoading(false);
      }
    }
  }, []);

  const fetchTomorrowBySlug = useCallback(async (slug: string, tomorrowDate: string) => {
    tomorrowAbortRef.current?.abort();
    const controller = new AbortController();
    tomorrowAbortRef.current = controller;

    setTomorrowLoading(true);
    try {
      const res = await fetch(
        `${getApiV1BaseUrl()}/prayer-times/${encodeURIComponent(slug)}/${tomorrowDate}`,
        { signal: controller.signal },
      );
      if (!res.ok) {
        setTomorrowDaily(null);
        return;
      }
      const payload = (await res.json()) as DailyPrayerResponse;
      setTomorrowDaily(payload);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setTomorrowDaily(null);
    } finally {
      if (!controller.signal.aborted) {
        setTomorrowLoading(false);
      }
    }
  }, []);

  const fetchMonthly = useCallback(async (slug: string, targetYear: number, targetMonth: number) => {
    monthlyAbortRef.current?.abort();
    const controller = new AbortController();
    monthlyAbortRef.current = controller;

    setMonthlyLoading(true);
    setMonthlyError(null);

    try {
      const mStr = String(targetMonth).padStart(2, '0');
      const res = await fetch(
        `${getApiV1BaseUrl()}/prayer-times/${encodeURIComponent(slug)}/${targetYear}/${mStr}`,
        { signal: controller.signal },
      );
      const payload = (await res.json()) as MonthlyPrayerResponse & ApiErrorResponse;
      if (!res.ok) {
        setMonthly(null);
        setMonthlyError(payload.error?.message || 'Monthly timetable is unavailable.');
        return;
      }
      setMonthly(payload);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setMonthly(null);
      setMonthlyError('Network error while fetching the monthly timetable.');
    } finally {
      if (!controller.signal.aborted) {
        setMonthlyLoading(false);
      }
    }
  }, []);

  // Live 1s Sri Lanka clock tick + automatic midnight rollover refresh
  const lastDateRef = useRef<string>(initialClock.dateStr);
  useEffect(() => {
    const tick = () => {
      const next = getColomboNow();
      setClock(next);
      if (next.dateStr !== lastDateRef.current) {
        lastDateRef.current = next.dateStr;
        tomorrowAttemptedKeyRef.current = null;
        setTomorrowDaily(null);
        fetchDailyBySlug(selectedSlug);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [fetchDailyBySlug, selectedSlug]);

  // Restore saved preferences + fallback client location fetch if SSR was skipped at build/cold start
  useEffect(() => {
    if (locations.length === 0) {
      fetch(`${getApiV1BaseUrl()}/locations`)
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (payload?.data && Array.isArray(payload.data)) {
            setLocations(payload.data);
          }
        })
        .catch(() => {});
    }

    try {
      const savedFmt = window.localStorage.getItem(STORAGE_TIME_FORMAT_KEY);
      if (savedFmt === '12h' || savedFmt === '24h') {
        setTimeFormat(savedFmt);
      }

      const urlParams = new URLSearchParams(window.location.search);
      const urlLoc = urlParams.get('location');
      const savedLoc = window.localStorage.getItem(STORAGE_LOCATION_KEY);
      const targetSlug = urlLoc || savedLoc || initialLocationSlug || DEFAULT_LOCATION_SLUG;

      if (targetSlug !== initialLocationSlug || !initialDaily) {
        if (targetSlug !== initialLocationSlug) {
          setTomorrowDaily(null);
          tomorrowAttemptedKeyRef.current = null;
        }
        setSelectedSlug(targetSlug);
        fetchDailyBySlug(targetSlug);
      }
    } catch {
      if (!initialDaily) {
        fetchDailyBySlug(selectedSlug);
      }
    }
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch tomorrow's schedule after Isha so the countdown and Fajr time are exact
  useEffect(() => {
    if (!daily || daily.data.date !== clock.dateStr) return;
    const ishaSecs = parseTimeToSeconds(daily.data.prayer_times.isha);
    if (ishaSecs === null || clock.totalSeconds < ishaSecs) return;

    const tomorrowDate = getTomorrowDateStr(clock.dateStr);
    if (
      tomorrowDaily?.data.location.slug === selectedSlug &&
      tomorrowDaily?.data.date === tomorrowDate
    ) {
      return;
    }

    const cacheKey = `${selectedSlug}:${tomorrowDate}`;
    if (tomorrowAttemptedKeyRef.current === cacheKey) return;

    tomorrowAttemptedKeyRef.current = cacheKey;
    fetchTomorrowBySlug(selectedSlug, tomorrowDate);
  }, [daily, selectedSlug, clock.dateStr, clock.totalSeconds, tomorrowDaily, fetchTomorrowBySlug]);

  // Keep monthly data loaded when Monthly view is opened or year/month/location changes
  useEffect(() => {
    if (view !== 'monthly') return;
    if (
      monthly &&
      monthly.meta.location === selectedSlug &&
      monthly.meta.year === year &&
      monthly.meta.month === month
    ) {
      return;
    }
    fetchMonthly(selectedSlug, year, month);
  }, [view, selectedSlug, year, month, monthly, fetchMonthly]);

  const handleSelectLocation = useCallback(
    (slug: string) => {
      setSelectedSlug(slug);
      setResolution(null);
      setLocationNotice(null);
      setTomorrowDaily(null);
      tomorrowAttemptedKeyRef.current = null;
      try {
        window.localStorage.setItem(STORAGE_LOCATION_KEY, slug);
      } catch {}
      syncUrlParams(slug, view, year, month);
      fetchDailyBySlug(slug);
      if (view === 'monthly') {
        fetchMonthly(slug, year, month);
      } else {
        setMonthly(null);
      }
    },
    [view, year, month, syncUrlParams, fetchDailyBySlug, fetchMonthly],
  );

  const handleDetectGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice('Browser geolocation is unavailable. Select your Sri Lankan zone from the list.');
      return;
    }

    setLocating(true);
    setLocationNotice(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `${getApiV1BaseUrl()}/prayer-times/today?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
          );
          const payload = (await res.json()) as DailyPrayerResponse & ApiErrorResponse;

          if (!res.ok) {
            // Even if today's date isn't in DB (e.g. DATA_NOT_AVAILABLE), resolve coordinates separately
            if (payload.error?.code === 'DATA_NOT_AVAILABLE') {
              const resolveRes = await fetch(
                `${getApiV1BaseUrl()}/locations/resolve?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(longitude)}`,
              );
              if (resolveRes.ok) {
                const resolvedPayload = await resolveRes.json();
                const resolvedSlug = resolvedPayload?.data?.resolved?.acju_location?.slug;
                if (resolvedSlug) {
                  setSelectedSlug(resolvedSlug);
                  setTomorrowDaily(null);
                  tomorrowAttemptedKeyRef.current = null;
                  setResolution({
                    method: resolvedPayload.data.resolved.method,
                    district: resolvedPayload.data.resolved.district,
                    ds_division: resolvedPayload.data.resolved.ds_division,
                    confidence: resolvedPayload.data.resolved.confidence,
                  });
                  try {
                    window.localStorage.setItem(STORAGE_LOCATION_KEY, resolvedSlug);
                  } catch {}
                  syncUrlParams(resolvedSlug, view, year, month);
                  fetchDailyBySlug(resolvedSlug);
                  if (view === 'monthly') fetchMonthly(resolvedSlug, year, month);
                  return;
                }
              }
            }

            setLocationNotice(
              payload.error?.message ||
                'Your coordinates could not be matched to a Sri Lankan zone. Select one manually.',
            );
            return;
          }

          const resolvedSlug = payload.data.location.slug;
          setSelectedSlug(resolvedSlug);
          setTomorrowDaily(null);
          tomorrowAttemptedKeyRef.current = null;
          setResolution(payload.data.location.resolution || null);
          setDaily(payload);
          setDailyErrorCode(null);
          setDailyErrorMessage(null);
          try {
            window.localStorage.setItem(STORAGE_LOCATION_KEY, resolvedSlug);
          } catch {}
          syncUrlParams(resolvedSlug, view, year, month);
          if (view === 'monthly') {
            fetchMonthly(resolvedSlug, year, month);
          } else {
            setMonthly(null);
          }
        } catch {
          setLocationNotice('Could not reach the location resolver. Select a Sri Lankan zone manually.');
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationNotice('Location access was denied. Choose your district or zone from the selector.');
        } else {
          setLocationNotice('Unable to determine GPS position right now. Choose your zone manually.');
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }, [view, year, month, syncUrlParams, fetchDailyBySlug, fetchMonthly]);

  const handleViewChange = useCallback(
    (nextView: ViewMode) => {
      setView(nextView);
      syncUrlParams(selectedSlug, nextView, year, month);
    },
    [selectedSlug, year, month, syncUrlParams],
  );

  const handleTimeFormatChange = useCallback((fmt: TimeFormat) => {
    setTimeFormat(fmt);
    try {
      window.localStorage.setItem(STORAGE_TIME_FORMAT_KEY, fmt);
    } catch {}
  }, []);

  const handleYearMonthChange = useCallback(
    (nextYear: number, nextMonth: number) => {
      setYear(nextYear);
      setMonth(nextMonth);
      syncUrlParams(selectedSlug, 'monthly', nextYear, nextMonth);
    },
    [selectedSlug, syncUrlParams],
  );

  const selectedLocationName = useMemo(
    () => locations.find((l) => l.slug === selectedSlug)?.name || daily?.data.location.name || selectedSlug,
    [locations, selectedSlug, daily],
  );

  return (
    <div className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      {/* Header Summary */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-fd-foreground">
              Sri Lanka Prayer Times
            </h1>
            <p className="text-sm text-fd-muted-foreground">
              {selectedLocationName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-fd-muted-foreground">
            <span>{formatLongDate(clock.dateStr)}</span>
            <span className="font-mono tabular-nums text-fd-foreground px-2.5 py-1 rounded-md border border-fd-border bg-fd-card">
              {formatClockDisplay(clock, timeFormat)} SLT
            </span>
          </div>
        </div>

        {/* Location Controls */}
        <LocationSelector
          locations={locations}
          selectedSlug={selectedSlug}
          resolution={resolution}
          locating={locating}
          locationNotice={locationNotice}
          onSelectLocation={handleSelectLocation}
          onDetectGps={handleDetectGps}
          onDismissNotice={() => setLocationNotice(null)}
        />
      </section>

      {/* View Switcher & Format Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-fd-border pb-4 no-print">
        <div
          role="tablist"
          aria-label="Prayer schedule view"
          className="inline-flex rounded-lg border border-fd-border bg-fd-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === 'daily'}
            onClick={() => handleViewChange('daily')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'daily'
                ? 'bg-fd-card text-fd-foreground shadow-xs border border-fd-border'
                : 'text-fd-muted-foreground hover:text-fd-foreground'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>Daily view</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={view === 'monthly'}
            onClick={() => handleViewChange('monthly')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === 'monthly'
                ? 'bg-fd-card text-fd-foreground shadow-xs border border-fd-border'
                : 'text-fd-muted-foreground hover:text-fd-foreground'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Monthly table</span>
          </button>
        </div>

        <div className="inline-flex items-center rounded-lg border border-fd-border bg-fd-muted p-1 text-xs">
          <button
            type="button"
            onClick={() => handleTimeFormatChange('12h')}
            aria-pressed={timeFormat === '12h'}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
              timeFormat === '12h'
                ? 'bg-fd-card text-fd-foreground shadow-xs border border-fd-border'
                : 'text-fd-muted-foreground hover:text-fd-foreground'
            }`}
          >
            12h
          </button>
          <button
            type="button"
            onClick={() => handleTimeFormatChange('24h')}
            aria-pressed={timeFormat === '24h'}
            className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
              timeFormat === '24h'
                ? 'bg-fd-card text-fd-foreground shadow-xs border border-fd-border'
                : 'text-fd-muted-foreground hover:text-fd-foreground'
            }`}
          >
            24h
          </button>
        </div>
      </div>

      {/* Main Content */}
      {view === 'daily' ? (
        <DailySchedule
          daily={daily}
          tomorrowDaily={tomorrowDaily}
          tomorrowLoading={tomorrowLoading}
          loading={dailyLoading}
          errorCode={dailyErrorCode}
          errorMessage={dailyErrorMessage}
          clock={clock}
          timeFormat={timeFormat}
          onOpenMonthly={() => handleViewChange('monthly')}
          onRetry={() => {
            tomorrowAttemptedKeyRef.current = null;
            fetchDailyBySlug(selectedSlug);
          }}
        />
      ) : (
        <MonthlyTable
          monthData={monthly}
          loading={monthlyLoading}
          errorMessage={monthlyError}
          year={year}
          month={month}
          availableYears={availableYears}
          todayDateStr={clock.dateStr}
          todayYear={clock.year}
          todayMonth={clock.month}
          timeFormat={timeFormat}
          onChangeYearMonth={handleYearMonthChange}
          onRetry={() => fetchMonthly(selectedSlug, year, month)}
        />
      )}
    </div>
  );
}
