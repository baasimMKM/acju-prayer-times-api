const linkClass = 'text-fd-foreground hover:underline';

export function SiteCredits() {
  return (
    <p className="text-center text-xs text-fd-muted-foreground">
      Daily Poster Portal by{' '}
      <a href="https://github.com/baasimMKM" target="_blank" rel="noopener noreferrer" className={linkClass}>
        baasimMKM
      </a>
      {', based on the original app by '}
      <a href="https://github.com/hasnizihar" target="_blank" rel="noopener noreferrer" className={linkClass}>
        KR Hasni Zihar
      </a>
    </p>
  );
}
