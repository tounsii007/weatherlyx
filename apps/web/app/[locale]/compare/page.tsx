import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';

import { CompareGrid } from '@/components/CompareGrid';

export default async function ComparePage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="mx-auto max-w-5xl px-4 pt-8 pb-24">
      <CompareGrid />
    </main>
  );
}
