'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUserSummary } from '@sm-sports/shared';

export interface CompareProductSnapshot {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  categoryName: string;
  pricePaise: number;
  mrpPaise: number;
  ratingAvg: number;
  imageUrl: string | null;
  specifications: Record<string, string>;
  warrantyInfo?: string | null;
}

export interface RecentlyViewedItem {
  id: string;
  slug: string;
  name: string;
  pricePaise: number;
  mrpPaise: number;
  brandName: string;
  imageUrl: string | null;
}

interface CommerceState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUserSummary | null;
  guestSessionId: string;
  isCartOpen: boolean;
  compareList: CompareProductSnapshot[];
  wishlistIds: string[];
  recentlyViewed: RecentlyViewedItem[];
  setSession: (payload: {
    user: AuthUserSummary;
    accessToken: string;
    refreshToken: string;
  }) => void;
  clearSession: () => void;
  setCartOpen: (open: boolean) => void;
  toggleCompare: (item: CompareProductSnapshot) => void;
  setWishlistIds: (ids: string[]) => void;
  toggleWishlistId: (id: string) => void;
  removeCompare: (id: string) => void;
  clearCompare: () => void;
  addRecentlyViewed: (item: RecentlyViewedItem) => void;
}

function generateSessionId() {
  return `guest_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
}

export const useCommerceStore = create<CommerceState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      guestSessionId: generateSessionId(),
      isCartOpen: false,
      compareList: [],
      wishlistIds: [],
      recentlyViewed: [],
      setSession: ({ user, accessToken, refreshToken }) =>
        set({ user, accessToken, refreshToken }),
      clearSession: () => set({ user: null, accessToken: null, refreshToken: null, wishlistIds: [] }),
      setCartOpen: (open) => set({ isCartOpen: open }),
      setWishlistIds: (ids) => set({ wishlistIds: ids }),
      toggleWishlistId: (id) => {
        const list = get().wishlistIds;
        set({
          wishlistIds: list.includes(id)
            ? list.filter((x) => x !== id)
            : [...list, id],
        });
      },
      toggleCompare: (item) => {
        const list = get().compareList;
        const exists = list.some((p) => p.id === item.id);
        if (exists) {
          set({ compareList: list.filter((p) => p.id !== item.id) });
        } else {
          set({ compareList: [...list.slice(-3), item] });
        }
      },
      removeCompare: (id) =>
        set({ compareList: get().compareList.filter((p) => p.id !== id) }),
      clearCompare: () => set({ compareList: [] }),
      addRecentlyViewed: (item) => {
        const filtered = get().recentlyViewed.filter((p) => p.id !== item.id);
        set({ recentlyViewed: [item, ...filtered].slice(0, 8) });
      },
    }),
    {
      name: 'sm-sports-storefront',
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        guestSessionId: state.guestSessionId,
        compareList: state.compareList,
        recentlyViewed: state.recentlyViewed,
      }),
    },
  ),
);
