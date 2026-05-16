'use client';
import { DEFAULT_UNITS_METRIC, type Units, type Place } from '@weatherlyx/shared';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { enqueue } from '@/lib/outbox';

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

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? '';

/**
 * Favourite mutations are **optimistic** — the local store updates
 * immediately so the UI reflects intent without a network round-trip.
 * The actual API call goes into the IndexedDB outbox so it survives
 * offline, tab close, and connectivity flapping.
 *
 * When the user is unauthenticated the outbox simply replays at next
 * login (or never, if they never sign in). The local list is still the
 * source of truth on this device.
 */
function syncFavoriteToBackend(kind: 'favorite.add' | 'favorite.remove', placeId: number) {
  if (typeof window === 'undefined') return;
  const url = kind === 'favorite.add'
    ? `${apiBase}/v1/me/favorites`
    : `${apiBase}/v1/me/favorites/${placeId}`;
  const method = kind === 'favorite.add' ? 'POST' : 'DELETE';
  const body = kind === 'favorite.add' ? { placeId } : undefined;
  void enqueue({ kind, url, method, ...(body !== undefined ? { body } : {}) }).catch(() => {
    /* IndexedDB not available (Safari private mode) — local store still updated. */
  });
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      units: DEFAULT_UNITS_METRIC,
      setUnits: (u) => set((s) => ({ units: { ...s.units, ...u } })),
      favorites: [],
      addFavorite: (p) =>
        set((s) => {
          if (s.favorites.some((f) => f.id === p.id)) return s;
          syncFavoriteToBackend('favorite.add', p.id);
          return { favorites: [...s.favorites, p] };
        }),
      removeFavorite: (id) =>
        set((s) => {
          syncFavoriteToBackend('favorite.remove', id);
          return { favorites: s.favorites.filter((f) => f.id !== id) };
        }),
      lastGeo: null,
      setGeo: (lat, lon) => set({ lastGeo: { lat, lon, at: Date.now() } }),
    }),
    { name: 'wxlyx-ui', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
);
