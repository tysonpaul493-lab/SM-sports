'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { ROLE_SLUGS, type AuthUserSummary } from '@sm-sports/shared';

interface AdminAuthState {
  user: AuthUserSummary | null;
  accessToken: string | null;
  refreshToken: string | null;
  setSession: (payload: {
    user: AuthUserSummary;
    accessToken: string;
    refreshToken: string;
  }) => void;
  clearSession: () => void;
  hasPermission: (perm: string) => boolean;
}

export const useAdminAuthStore = create<AdminAuthState>()(
  persist(
    (set, get) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      setSession: ({ user, accessToken, refreshToken }) =>
        set({ user, accessToken, refreshToken }),
      clearSession: () => set({ user: null, accessToken: null, refreshToken: null }),
      hasPermission: (perm) => {
        const u = get().user;
        if (!u) return false;
        if (u.role === ROLE_SLUGS.SUPER_ADMIN) return true;
        return u.permissions.includes(perm);
      },
    }),
    {
      name: 'sm-sports-admin-auth',
    },
  ),
);
