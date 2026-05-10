import { redirect } from 'next/navigation';

import { defaultLocale } from '@/i18n';

export default function Root() {
  // Negotiation usually happens in middleware. This is a server-side fallback.
  redirect(`/${defaultLocale}`);
}
