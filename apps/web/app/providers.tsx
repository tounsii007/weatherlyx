'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from 'next-themes';
import { useState, type ReactNode } from 'react';
import { createClient } from '@weatherlyx/api';

import { ApiContext } from '@/lib/api-context';

interface ProvidersProps {
  children: ReactNode;
  locale: string;
  apiBaseUrl: string;
}

export function Providers({ children, locale, apiBaseUrl }: ProvidersProps) {
  const [qc] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 5 * 60_000,
            gcTime: 30 * 60_000,
            retry: 1,
            refetchOnWindowFocus: 'always',
          },
        },
      }),
  );
  const [client] = useState(() => createClient({ baseUrl: apiBaseUrl, locale }));

  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <ApiContext.Provider value={client}>
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      </ApiContext.Provider>
    </ThemeProvider>
  );
}
