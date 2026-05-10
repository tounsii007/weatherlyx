import { getRequestConfig } from 'next-intl/server';
import { messages, negotiateLocale, type SupportedLocale } from '@weatherlyx/i18n';

export const locales: SupportedLocale[] = ['en','de','fr','ar','es','it','tr','hi','zh','pt'];
export const defaultLocale: SupportedLocale = 'en';

export default getRequestConfig(async ({ locale }) => {
  const negotiated = negotiateLocale(locale);
  return {
    locale: negotiated,
    messages: messages[negotiated] as Record<string, string>,
    timeZone: 'UTC',
  };
});
