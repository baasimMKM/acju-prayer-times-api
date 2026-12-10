import type { Metadata } from 'next';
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
    </main>
  );
}
