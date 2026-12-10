import type { Metadata } from 'next';
import { SiteCredits } from '@/components/SiteCredits';
import { PosterStudio } from '@/components/poster/PosterStudio';

export const metadata: Metadata = {
  title: 'Daily poster',
  description: 'Download the daily Colombo prayer times poster as a PNG.',
  robots: { index: false },
};

export default function PosterPage() {
  return (
    <main className="flex-1 flex flex-col bg-fd-background text-fd-foreground">
      <PosterStudio />
      <footer className="mt-auto border-t border-fd-border px-4 py-6">
        <SiteCredits />
      </footer>
    </main>
  );
}
