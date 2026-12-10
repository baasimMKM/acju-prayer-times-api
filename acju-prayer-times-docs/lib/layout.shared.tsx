import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';

export function BrandLogo() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 512 512"
      fill="none"
      role="img"
      aria-label={appName}
      className="shrink-0"
    >
      <rect x="16" y="16" width="480" height="480" rx="112" fill="#0A0A0A" stroke="#262626" strokeWidth="14" />
      <path
        d="M 216.02 106.5 A 158 158 0 1 0 399.5 289.98 A 130 130 0 1 1 216.02 106.5 Z"
        fill="#10B981"
      />
      <line x1="304" y1="204" x2="304" y2="128" stroke="#F5F5F5" strokeWidth="30" strokeLinecap="round" />
      <line x1="304" y1="204" x2="366" y2="240" stroke="#F5F5F5" strokeWidth="30" strokeLinecap="round" />
      <circle cx="304" cy="204" r="22" fill="#F5F5F5" />
    </svg>
  );
}

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <BrandLogo />,
    },
    links: [
      { text: 'Prayer Times', url: '/' },
      { text: 'Daily Poster', url: '/poster' },
      { text: 'Docs', url: '/docs', active: 'nested-url' },
      { text: 'API Reference', url: '/docs/api-reference' },
      { text: 'Status', url: '/status' },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
