'use client';
import { createContext, useContext } from 'react';
import type { WeatherlyClient } from '@weatherlyx/api';

export const ApiContext = createContext<WeatherlyClient | null>(null);

export function useApi(): WeatherlyClient {
  const c = useContext(ApiContext);
  if (!c) throw new Error('ApiContext missing — wrap tree in <Providers>');
  return c;
}
