import en from './locales/en.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import ar from './locales/ar.json';
import es from './locales/es.json';
import it from './locales/it.json';
import tr from './locales/tr.json';
import hi from './locales/hi.json';
import zh from './locales/zh.json';
import pt from './locales/pt.json';

import { SUPPORTED_LOCALES, isRTL, type SupportedLocale } from '@weatherlyx/shared';

export const messages = { en, de, fr, ar, es, it, tr, hi, zh, pt } as const;

export type MessageKey = keyof typeof en;

export function negotiateLocale(input?: string | null): SupportedLocale {
  if (!input) return 'en';
  const lower = input.toLowerCase();
  const direct = (SUPPORTED_LOCALES as readonly string[]).find((l) => l === lower);
  if (direct) return direct as SupportedLocale;
  const base = lower.split('-')[0];
  const fallback = (SUPPORTED_LOCALES as readonly string[]).find((l) => l === base);
  return (fallback as SupportedLocale) ?? 'en';
}

export { isRTL, SUPPORTED_LOCALES, type SupportedLocale };
