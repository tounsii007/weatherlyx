import { isRTL, SUPPORTED_LOCALES } from '@weatherlyx/shared';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages, unstable_setRequestLocale as setRequestLocale } from 'next-intl/server';

import { RegisterSW } from '@/app/_lib/register-sw';
import { Providers } from '@/app/providers';
import { LiveAlertBanner } from '@/components/LiveAlertBanner';
import { NavBar } from '@/components/NavBar';

const LOCALES = SUPPORTED_LOCALES;
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://weatherlyx.app';

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const messages = await getMessages();
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

  return (
    <html lang={locale} dir={isRTL(locale) ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        {/* hreflang alternates so Google understands the locale variants compete on
            the same query, not against each other. */}
        {LOCALES.map((l) => (
          <link key={l} rel="alternate" hrefLang={l} href={`${SITE}/${l}`} />
        ))}
        <link rel="alternate" hrefLang="x-default" href={`${SITE}/en`} />
      </head>
      <body className="font-sans antialiased min-h-dvh">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers locale={locale} apiBaseUrl={apiBaseUrl}>
            <LiveAlertBanner />
            <NavBar />
            {/* Mobile bottom nav is fixed-position 56px tall — keep main
                content from hiding behind it. */}
            <div className="pb-16 md:pb-0">
              {children}
            </div>
          </Providers>
          <RegisterSW />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
