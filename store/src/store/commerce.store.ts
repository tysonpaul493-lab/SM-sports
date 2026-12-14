'use client';

import type { AuthUserSummary } from '@sm-sports/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CompareItem {
  id: string;
  slug: string;
  name: string;
  brandName: string;
  categoryName?: string;
  pricePaise: number;
  mrpPaise: number;
  imageUrl?: string | null;
  ratingAvg: number;
  specifications?: Record<string, string> | null;
  warrantyInfo?: string | null;
}

export interface RecentItem {
  id: string;
  slug: string;
  name: string;
  brandName?: string;
  pricePaise: number;
  mrpPaise?: number;
  imageUrl?: string | null;
}

interface CommerceState {
  user: AuthUserSummary | null;
  accessToken: string | null;
  guestSessionId: string;
  compareList: CompareItem[];
  recentlyViewed: RecentItem[];
  wishlistIds: string[];
  isCartOpen: boolean;
  setSession: (payload: {
    user: AuthUserSummary;
    accessToken?: string | null;
  }) => void;
  setAccessToken: (accessToken: string | null) => void;
  updateUser: (partial: Partial<AuthUserSummary>) => void;
  clearSession: () => void;
  setCartOpen: (open: boolean) => void;
  setWishlistIds: (ids: string[]) => void;
  toggleWishlistId: (id: string) => void;
  toggleCompare: (item: CompareItem) => { added: boolean; message?: string };
  removeCompare: (id: string) => void;
  clearCompare: () => void;
  addRecentlyViewed: (item: RecentItem) => void;
}

function generateGuestId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `guest_${crypto.randomUUID()}`;
  }
  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const useCommerceStore = create<CommerceState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      guestSessionId: generateGuestId(),
      compareList: [],
      recentlyViewed: [],
      wishlistIds: [],
      isCartOpen: false,

      setSession: ({ user, accessToken }) =>
        set((state) => ({
          user,
          accessToken: accessToken !== undefined ? accessToken : state.accessToken,
        })),
      setAccessToken: (accessToken) => set({ accessToken }),
      updateUser: (partial) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...partial } : null,
        })),
      clearSession: () => set({ user: null, accessToken: null, wishlistIds: [] }),
      setCartOpen: (isCartOpen) => set({ isCartOpen }),
      setWishlistIds: (wishlistIds) => set({ wishlistIds }),
      toggleWishlistId: (id) =>
        set((state) => ({
          wishlistIds: state.wishlistIds.includes(id)
            ? state.wishlistIds.filter((i) => i !== id)
            : [...state.wishlistIds, id],
        })),

      toggleCompare: (item) => {
        const list = get().compareList;
        const exists = list.some((i) => i.id === item.id);
        if (exists) {
          set({ compareList: list.filter((i) => i.id !== item.id) });
          return { added: false, message: 'Removed from compare' };
        }
        if (list.length >= 4) {
          return { added: false, message: 'You can compare up to 4 products at once' };
        }
        set({ compareList: [...list, item] });
        return { added: true, message: 'Added to compare' };
      },

      removeCompare: (id) =>
        set((state) => ({
          compareList: state.compareList.filter((i) => i.id !== id),
        })),
      clearCompare: () => set({ compareList: [] }),

      addRecentlyViewed: (item) =>
        set((state) => {
          const filtered = state.recentlyViewed.filter((i) => i.id !== item.id);
          return { recentlyViewed: [item, ...filtered].slice(0, 8) };
        }),
    }),
    {
      name: 'sm-sports-storefront',
      partialize: (state) => ({
        user: state.user,
        guestSessionId: state.guestSessionId,
        compareList: state.compareList,
        recentlyViewed: state.recentlyViewed,
      }),
    },
  ),
);
