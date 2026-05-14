import type { Metadata, Viewport } from 'next';
import { Inter, Manrope } from 'next/font/google';

import './globals.css';

// Next's font loaders register CSS variables via side effects; the returned
// objects aren't otherwise used in this root layout because the locale-aware
// layout actually renders <html>. Underscore-prefixed so the unused-vars lint
// rule still treats real dead bindings as errors.
const _sans = Inter({ subsets: ['latin'], variable: '--font-sans' });
const _display = Manrope({ subsets: ['latin'], variable: '--font-display' });
void _sans;
void _display;

export const metadata: Metadata = {
  title: { default: 'WeatherlyX', template: '%s · WeatherlyX' },
  description: 'Weather you can plan around.',
  manifest: '/manifest.webmanifest',
  applicationName: 'WeatherlyX',
  appleWebApp: { capable: true, title: 'WeatherlyX', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8fafc' },
    { media: '(prefers-color-scheme: dark)',  color: '#0a0f1c' },
  ],
  initialScale: 1,
  width: 'device-width',
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The actual <html> tag with locale + dir is set in [locale]/layout.tsx
  return children;
}
