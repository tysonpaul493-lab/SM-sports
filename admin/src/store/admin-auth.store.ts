'use client';

import { ROLE_SLUGS, type AuthUserSummary } from '@sm-sports/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminAuthState {
  user: AuthUserSummary | null;
  accessToken: string | null;
  setSession: (payload: { user: AuthUserSummary; accessToken?: string | null }) => void;
  setAccessToken: (accessToken: string | null) => void;
  clearSession: () => void;
  hasPermission: (perm: string) => boolean;
}

export const useAdminAuthStore = create<AdminAuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      setSession: ({ user, accessToken }) =>
        set((state) => ({
          user,
          accessToken: accessToken !== undefined ? accessToken : state.accessToken,
        })),
      setAccessToken: (accessToken) => set({ accessToken }),
      clearSession: () => set({ user: null, accessToken: null }),
      hasPermission: (perm) => {
        const u = get().user;
        if (!u) return false;
        if (u.role === ROLE_SLUGS.SUPER_ADMIN) return true;
        return Array.isArray(u.permissions) && u.permissions.includes(perm);
      },
    }),
    {
      name: 'sm-sports-admin-auth',
      partialize: (state) => ({
        user: state.user,
      }),
    },
  ),
);
