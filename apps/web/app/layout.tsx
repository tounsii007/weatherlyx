import type { Metadata, Viewport } from 'next';
import { Inter, Manrope } from 'next/font/google';

import './globals.css';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans' });
const display = Manrope({ subsets: ['latin'], variable: '--font-display' });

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
