'use client';
import { DEFAULT_UNITS_METRIC, type Units, type Place } from '@weatherlyx/shared';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface UiState {
  units: Units;
  setUnits: (u: Partial<Units>) => void;
  /** ordered list of saved places */
  favorites: Place[];
  addFavorite: (p: Place) => void;
  removeFavorite: (id: number) => void;
  /** last seen geolocation */
  lastGeo: { lat: number; lon: number; at: number } | null;
  setGeo: (lat: number, lon: number) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      units: DEFAULT_UNITS_METRIC,
      setUnits: (u) => set((s) => ({ units: { ...s.units, ...u } })),
      favorites: [],
      addFavorite: (p) =>
        set((s) => (s.favorites.some((f) => f.id === p.id)
          ? s
          : { favorites: [...s.favorites, p] })),
      removeFavorite: (id) =>
        set((s) => ({ favorites: s.favorites.filter((f) => f.id !== id) })),
      lastGeo: null,
      setGeo: (lat, lon) => set({ lastGeo: { lat, lon, at: Date.now() } }),
    }),
    { name: 'wxlyx-ui', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
