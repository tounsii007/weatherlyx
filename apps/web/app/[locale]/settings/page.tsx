import { unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';
import { getTranslations } from 'next-intl/server';

import { SettingsClient } from './_settings-client';

export const dynamic = 'force-dynamic';

/**
 * Settings — units, locale, notifications, theme.
 *
 * The shell is a server component so we get free localisation + SEO; the
 * interactive bits (segmented controls, push opt-in) live in
 * `_settings-client.tsx` to keep `useUi`/EventSource/etc. on the client.
 */
export default async function SettingsPage({
  params,
}: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const title = t.has('settings.title') ? t('settings.title') : 'Settings';
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? '';
  return (
    <main className="mx-auto max-w-2xl px-4 pt-12 pb-24 text-card-fg">
      <h1 className="text-2xl font-semibold mb-6">{title}</h1>
      <SettingsClient apiBaseUrl={apiBaseUrl} />
    </main>
  );
}
