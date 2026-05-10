import { NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import { isRTL, SUPPORTED_LOCALES } from '@weatherlyx/shared';

import { Providers } from '@/app/providers';

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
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
      <body className="font-sans antialiased min-h-dvh">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <Providers locale={locale} apiBaseUrl={apiBaseUrl}>
            {children}
          </Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
