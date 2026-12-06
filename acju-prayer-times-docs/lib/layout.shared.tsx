import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';

export function BrandLogo() {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <svg
        width="22"
        height="22"
        viewBox="0 0 512 512"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <mask id="nav-crescent-cutout">
            <rect width="512" height="512" fill="black" />
            <circle cx="244" cy="262" r="158" fill="white" />
            <circle cx="302" cy="204" r="130" fill="black" />
          </mask>
        </defs>
        <rect x="16" y="16" width="480" height="480" rx="112" fill="#0A0A0A" stroke="#262626" strokeWidth="14" />
        <rect width="512" height="512" fill="#10B981" mask="url(#nav-crescent-cutout)" />
        <line x1="304" y1="204" x2="304" y2="128" stroke="#F5F5F5" strokeWidth="30" strokeLinecap="round" />
        <line x1="304" y1="204" x2="366" y2="240" stroke="#F5F5F5" strokeWidth="30" strokeLinecap="round" />
        <circle cx="304" cy="204" r="22" fill="#F5F5F5" />
      </svg>
      <span>{appName}</span>
    </span>
  );
}

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: <BrandLogo />,
    },
    links: [
      { text: 'Prayer Times', url: '/' },
      { text: 'Docs', url: '/docs', active: 'nested-url' },
      { text: 'API Reference', url: '/docs/api-reference' },
      { text: 'Status', url: '/status' },
    ],
    githubUrl: `https://github.com/${gitConfig.user}/${gitConfig.repo}`,
  };
}
