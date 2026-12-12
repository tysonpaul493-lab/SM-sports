'use client';

import axios from 'axios';
import { getPublicApiUrl } from '@/lib/env';
import { useCommerceStore } from '@/store/commerce.store';

export const api = axios.create({
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  config.baseURL = getPublicApiUrl();
  const state = useCommerceStore.getState();
  if (state.accessToken) {
    config.headers.Authorization = `Bearer ${state.accessToken}`;
  }
  if (state.guestSessionId) {
    config.headers['x-cart-session'] = state.guestSessionId;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const state = useCommerceStore.getState();
      if (!state.refreshToken) {
        return Promise.reject(error);
      }

      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${getPublicApiUrl()}/auth/refresh`, {
            refreshToken: state.refreshToken,
          })
          .then((res) => {
            useCommerceStore.getState().setSession({
              user: res.data.user,
              accessToken: res.data.accessToken,
              refreshToken: res.data.refreshToken,
            });
            return res.data.accessToken as string;
          })
          .catch(() => {
            useCommerceStore.getState().clearSession();
            return null;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newToken = await refreshPromise;
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);
