import { siteUrl } from '@/lib/shared';
import { SiteCredits } from '@/components/SiteCredits';
import Link from 'next/link';

export const metadata = {
  title: 'Developer Guide',
  description: 'Independent ACJU-sourced prayer-time REST API for Sri Lanka.',
};

export default function GuidePage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        url: `${siteUrl}/guide`,
        name: 'SalahSL API Documentation',
        description: 'Developer-friendly REST API providing Islamic prayer times for Sri Lanka.',
      },
      {
        '@type': 'SoftwareApplication',
        name: 'SalahSL API',
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Any',
        description: 'Independent ACJU-sourced prayer-time API for Sri Lanka.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  };

  return (
    <main className="flex flex-col min-h-screen bg-fd-background text-fd-foreground selection:bg-fd-muted">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Hero */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-20">
        <div className="max-w-3xl w-full text-center space-y-8">
          <div className="space-y-4">
            <h1 className="text-sm font-mono tracking-widest text-fd-muted-foreground uppercase">SalahSL API</h1>
            <h2 className="text-4xl md:text-5xl lg:text-6xl font-semibold tracking-tight leading-tight">
              Prayer-time infrastructure<br />for Sri Lanka.
            </h2>
            <p className="text-lg text-fd-muted-foreground max-w-xl mx-auto pt-4">
              Independent ACJU-sourced prayer-time API<br />
              built by{' '}
              <a
                href="https://github.com/hasnizihar/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-fd-foreground hover:underline hover:text-fd-primary"
              >
                KR Hasni Zihar
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
            <Link
              href="/docs"
              className="h-10 px-6 inline-flex items-center justify-center bg-fd-primary text-fd-primary-foreground font-medium text-sm rounded transition-opacity hover:opacity-90"
            >
              Read the Docs
            </Link>
            <Link
              href="/docs/api-reference"
              className="h-10 px-6 inline-flex items-center justify-center border border-fd-border bg-fd-card text-fd-foreground font-medium text-sm rounded transition-colors hover:bg-fd-secondary"
            >
              API Reference
            </Link>
            <Link
              href="/"
              className="h-10 px-6 inline-flex items-center justify-center border border-fd-border bg-fd-secondary text-fd-foreground font-medium text-sm rounded transition-colors hover:bg-fd-accent"
            >
              Open Prayer Times
            </Link>
          </div>

          <div className="pt-12 max-w-2xl mx-auto">
            <div className="text-left bg-fd-card border border-fd-border rounded-lg overflow-hidden">
              <div className="flex items-center px-4 py-2 border-b border-fd-border bg-fd-secondary">
                <span className="text-xs font-mono text-fd-muted-foreground">
                  GET /api/v1/prayer-times/today?lat=7.2906&amp;lng=81.6337
                </span>
              </div>
              <div className="p-4 overflow-x-auto">
                <pre className="text-sm font-mono text-fd-foreground !bg-transparent !border-0 p-0 m-0">
                  <code>{`{
  "data": {
    "location": {
      "slug": "batticaloa-ampara"
    },
    "date": "2026-12-06",
    "prayer_times": {
      "fajr": "04:41",
      "sunrise": "06:04",
      "dhuhr": "11:56",
      "asr": "15:17",
      "maghrib": "17:47",
      "isha": "19:01"
    }
  }
}`}</code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Cards */}
      <div className="border-t border-fd-border bg-fd-card">
        <div className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          <div className="space-y-2.5">
            <h3 className="text-fd-foreground font-medium">GPS to ACJU zone</h3>
            <p className="text-fd-muted-foreground text-sm leading-relaxed">
              Resolve Sri Lankan coordinates into the matching ACJU zone.
            </p>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-fd-foreground font-medium">13 Locations</h3>
            <p className="text-fd-muted-foreground text-sm leading-relaxed">
              Structured location slugs covering every Sri Lankan district.
            </p>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-fd-foreground font-medium">REST API</h3>
            <p className="text-fd-muted-foreground text-sm leading-relaxed">
              Simple HTTP + JSON designed to be consumed by any application.
            </p>
          </div>
          <div className="space-y-2.5">
            <h3 className="text-fd-foreground font-medium">OpenAPI</h3>
            <p className="text-fd-muted-foreground text-sm leading-relaxed">
              Machine-readable API contract for developers and tooling.
            </p>
          </div>
        </div>
      </div>

      <footer className="py-8 text-center text-sm text-fd-muted-foreground bg-fd-card">
        &copy; {new Date().getFullYear()}{' '}
        <a
          href="https://github.com/hasnizihar/"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-fd-foreground transition-colors"
        >
          KR Hasni Zihar
        </a>
        . All rights reserved.
        <div className="mt-3">
          <SiteCredits />
        </div>
      </footer>
    </main>
  );
}
