import { fileURLToPath } from 'node:url';
import { createMDX } from 'fumadocs-mdx/next';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const withMDX = createMDX({
  outDir: fileURLToPath(new URL('./.source', import.meta.url)),
});

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
  async headers() {
    return [
      {
        // PhotoCraft's program files carry a hash in their names, so they never change.
        source: '/photocraft/app/:file(photocraft-web-.*\\.part-.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
  // This fork has no database, so prayer times come from the original SalahSL public API.
  async rewrites() {
    return {
      fallback: [
        {
          source: '/api/v1/:path*',
          destination: 'https://salahsl.vercel.app/api/v1/:path*',
        },
      ],
    };
  },
  async redirects() {
    return [
      {
        source: '/guide/docs',
        destination: '/docs',
        permanent: true,
      },
      {
        source: '/guide/docs/:path*',
        destination: '/docs/:path*',
        permanent: true,
      },
      {
        source: '/guide/status',
        destination: '/status',
        permanent: true,
      },
    ];
  },
};

export default withMDX(config);
