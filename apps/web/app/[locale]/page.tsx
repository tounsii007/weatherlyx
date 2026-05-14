import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';

import { getEdgeGeo } from '@/app/_lib/nonce';
import { HomeDashboard } from '@/components/HomeDashboard';
import { HomeSkeleton } from '@/components/HomeSkeleton';

/**
 * Home page reads edge-geo hints from middleware. If Cloudflare/Vercel passed us a
 * latitude/longitude, we hand them to the client so the dashboard can render with
 * a real forecast on the very first paint — no browser permission dialog needed.
 *
 * The user can still click "use my location" to upgrade to high-precision later.
 */
export default async function HomePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const geo = await getEdgeGeo();
  return (
    <main className="relative mx-auto max-w-3xl px-4 pt-8 pb-24">
      <Suspense fallback={<HomeSkeleton />}>
        <HomeDashboard initialGeo={geo} />
      </Suspense>
    </main>
  );
}
