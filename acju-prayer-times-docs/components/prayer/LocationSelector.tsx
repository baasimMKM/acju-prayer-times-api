'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, LocateFixed, MapPin, Search, X } from 'lucide-react';
import type { LocationItem, ResolutionMeta } from '@/lib/prayer-times';

interface LocationSelectorProps {
  locations: LocationItem[];
  selectedSlug: string;
  resolution: ResolutionMeta | null;
  locating: boolean;
  locationNotice: string | null;
  onSelectLocation: (slug: string) => void;
  onDetectGps: () => void;
  onDismissNotice: () => void;
}

export function LocationSelector({
  locations,
  selectedSlug,
  resolution,
  locating,
  locationNotice,
  onSelectLocation,
  onDetectGps,
  onDismissNotice,
}: LocationSelectorProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedLocation = useMemo(
    () => locations.find((loc) => loc.slug === selectedSlug) || null,
    [locations, selectedSlug],
  );

  const filteredLocations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return locations;
    return locations.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.slug.toLowerCase().includes(q) ||
        (loc.districts && loc.districts.toLowerCase().includes(q)),
    );
  }, [locations, query]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    const frame = requestAnimationFrame(() => searchInputRef.current?.focus());

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  return (
    <div className="space-y-3 no-print">
      <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <div ref={containerRef} className="relative flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-expanded={open}
            aria-haspopup="listbox"
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-fd-border bg-fd-card text-left hover:bg-fd-secondary/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 shrink-0 text-emerald-500" />
              <span className="truncate text-sm font-medium text-fd-foreground">
                {selectedLocation ? selectedLocation.name : selectedSlug}
              </span>
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 text-fd-muted-foreground transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>

          {open && (
            <div
              role="listbox"
              aria-label="ACJU Prayer Time Zones"
              className="absolute z-30 mt-1.5 w-full rounded-lg border border-fd-border bg-fd-popover shadow-lg overflow-hidden"
            >
              <div className="p-2 border-b border-fd-border flex items-center gap-2 bg-fd-secondary/50">
                <Search className="w-4 h-4 text-fd-muted-foreground shrink-0 ml-1" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search district or zone (e.g. Kandy, Colombo, Ampara)..."
                  className="w-full bg-transparent text-sm text-fd-foreground placeholder:text-fd-muted-foreground focus:outline-none py-1"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="p-1 text-fd-muted-foreground hover:text-fd-foreground"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto py-1">
                {filteredLocations.length === 0 ? (
                  <p className="px-3.5 py-4 text-sm text-fd-muted-foreground">
                    No matching ACJU zones found.
                  </p>
                ) : (
                  filteredLocations.map((loc) => {
                    const isSelected = loc.slug === selectedSlug;
                    return (
                      <button
                        key={loc.slug}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onSelectLocation(loc.slug);
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium'
                            : 'text-fd-foreground hover:bg-fd-secondary'
                        }`}
                      >
                        <span className="truncate">{loc.name}</span>
                        {isSelected && (
                          <span className="text-[11px] font-mono shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/15">
                            Selected
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onDetectGps}
          disabled={locating}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-fd-border bg-fd-card hover:bg-fd-secondary text-sm font-medium text-fd-foreground transition-colors disabled:opacity-60 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fd-ring"
        >
          <LocateFixed className={`w-4 h-4 text-emerald-500 ${locating ? 'animate-spin' : ''}`} />
          <span>{locating ? 'Detecting...' : 'Use my location'}</span>
        </button>
      </div>

      {resolution && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-fd-muted-foreground">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-medium">
            GPS resolved
          </span>
          <span>
            {resolution.ds_division && resolution.ds_division !== resolution.district
              ? `${resolution.ds_division}, ${resolution.district} District`
              : `${resolution.district} District`}
          </span>
        </div>
      )}

      {locationNotice && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs sm:text-sm text-fd-foreground"
        >
          <span>{locationNotice}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
            className="text-fd-muted-foreground hover:text-fd-foreground shrink-0 mt-0.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
