import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SalahSL | Sri Lanka Prayer Times',
    short_name: 'SalahSL',
    description: 'Daily and monthly Islamic prayer times across Sri Lanka.',
    start_url: '/poster',
    id: '/',
    shortcuts: [
      { name: 'Daily poster', url: '/poster' },
      { name: 'Prayer times', url: '/' },
    ],
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#0A0A0A',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
