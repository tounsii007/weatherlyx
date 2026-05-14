import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';

import { RadarMap } from '@/components/RadarMap';

export default async function RadarPage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="h-dvh w-dvw">
      <RadarMap />
    </main>
  );
}
