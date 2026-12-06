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
