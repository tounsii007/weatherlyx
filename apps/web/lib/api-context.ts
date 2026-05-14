'use client';
import type { WeatherlyClient } from '@weatherlyx/api';
import { createContext, useContext } from 'react';

export const ApiContext = createContext<WeatherlyClient | null>(null);

export function useApi(): WeatherlyClient {
  const c = useContext(ApiContext);
  if (!c) throw new Error('ApiContext missing — wrap tree in <Providers>');
  return c;
}
