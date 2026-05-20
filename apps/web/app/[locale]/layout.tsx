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
        {/* Ambient page gradient — sits under everything and never blocks pointer
            events.  Composes with the per-page AnimatedBackground component
            which overlays this with a weather-tinted gradient. */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-0 -z-20 bg-[radial-gradient(ellipse_at_top,hsl(var(--weather-glow)/0.18),transparent_55%)]"
        />

        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers locale={locale} apiBaseUrl={apiBaseUrl}>
            <LiveAlertBanner />
            <NavBar />
            {/* Mobile bottom nav is fixed-position ~64px tall (plus safe area)
                — keep main content clear. md+: bottom nav disappears. */}
            <div className="pb-24 md:pb-8">
              {children}
            </div>
          </Providers>
          <RegisterSW />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
