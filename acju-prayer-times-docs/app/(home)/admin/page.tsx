import type { Metadata } from 'next';
import { SiteCredits } from '@/components/SiteCredits';
import { AdminLogin } from '@/components/admin/AdminLogin';
import { AdminStudio } from '@/components/admin/AdminStudio';
import { adminReady, isAdmin } from '@/lib/admin-auth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Poster admin',
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const signedIn = await isAdmin();
  return (
    <main className="flex-1 flex flex-col bg-fd-background text-fd-foreground">
      {signedIn ? <AdminStudio /> : <AdminLogin ready={adminReady()} />}
      <footer className="mt-auto border-t border-fd-border px-4 py-6">
        <SiteCredits />
      </footer>
    </main>
  );
}
