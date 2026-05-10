import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';

import { HomeDashboard } from '@/components/HomeDashboard';
import { HomeSkeleton } from '@/components/HomeSkeleton';

export default async function HomePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="relative mx-auto max-w-3xl px-4 pt-8 pb-24">
      <Suspense fallback={<HomeSkeleton />}>
        <HomeDashboard />
      </Suspense>
    </main>
  );
}
