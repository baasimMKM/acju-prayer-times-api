import type { BaseLayoutProps } from 'fumadocs-ui/layouts/shared';
import { appName, gitConfig } from './shared';

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: appName,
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
