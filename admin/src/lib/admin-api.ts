'use client';

import axios from 'axios';
import { getAdminApiUrl } from '@/lib/env';
import { useAdminAuthStore } from '@/store/admin-auth.store';

export const adminApi = axios.create({
  headers: { 'Content-Type': 'application/json' },
});

adminApi.interceptors.request.use((config) => {
  config.baseURL = getAdminApiUrl();
  const token = useAdminAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

adminApi.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const state = useAdminAuthStore.getState();
      if (!state.refreshToken) {
        state.clearSession();
        return Promise.reject(error);
      }

      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${getAdminApiUrl()}/auth/refresh`, {
            refreshToken: state.refreshToken,
          })
          .then((res) => {
            useAdminAuthStore.getState().setSession({
              user: res.data.user,
              accessToken: res.data.accessToken,
              refreshToken: res.data.refreshToken,
            });
            return res.data.accessToken as string;
          })
          .catch(() => {
            useAdminAuthStore.getState().clearSession();
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const nextToken = await refreshPromise;
      if (nextToken) {
        original.headers.Authorization = `Bearer ${nextToken}`;
        return adminApi(original);
      }
    }
    return Promise.reject(error);
  },
);
