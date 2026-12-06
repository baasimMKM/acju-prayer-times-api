import { RootProvider } from 'fumadocs-ui/provider/next';
import './global.css';
import { Inter, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
});

import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: {
    template: '%s | SalahSL',
    default: 'SalahSL | Sri Lanka Prayer Times',
  },
  description: 'Accurate Islamic prayer times for Sri Lanka sourced from ACJU, featuring automatic location detection, daily timings, monthly timetables, and a free REST API.',
  keywords: [
    'Sri Lanka prayer times',
    'ACJU prayer times',
    'SalahSL',
    'Colombo prayer times',
    'Sri Lanka prayer times API',
    'Fajr Dhuhr Asr Maghrib Isha Sri Lanka',
    'Islamic calendar Sri Lanka',
  ],
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://salahsl.vercel.app'),
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'SalahSL | Sri Lanka Prayer Times',
    description: 'Accurate ACJU Islamic prayer times across Sri Lanka with GPS location detection, daily schedule, and monthly timetables.',
    type: 'website',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SalahSL | Sri Lanka Prayer Times',
    description: 'Accurate ACJU Islamic prayer times across Sri Lanka with daily and monthly schedules.',
  },
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <body className="flex flex-col min-h-screen bg-fd-background text-fd-foreground antialiased">
        <RootProvider>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
