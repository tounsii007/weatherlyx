export const DEFAULT_LOCALE = 'en';
export const SUPPORTED_LOCALES = [
  'en', 'de', 'fr', 'ar', 'es', 'it', 'tr', 'hi', 'zh', 'pt',
] as const;
export type SupportedLocale = typeof SUPPORTED_LOCALES[number];
export const RTL_LOCALES: readonly SupportedLocale[] = ['ar'] as const;

export const isRTL = (locale: string) => RTL_LOCALES.includes(locale as SupportedLocale);

export const CACHE_TTL = {
  current:  5 * 60,
  hourly:   10 * 60,
  daily:    30 * 60,
  alerts:   60,
  airQuality: 15 * 60,
  places:    24 * 60 * 60,
} as const;

export const FORECAST_HOURS_DEFAULT = 48;
export const FORECAST_DAYS_DEFAULT = 7;
export const FORECAST_DAYS_PREMIUM = 16;
