'use client';

import type { AuthUserSummary } from '@sm-sports/shared';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useCommerceStore } from '@/store/commerce.store';
import { getApiBaseUrl } from './env';

export const api = axios.create({
  withCredentials: true,
  timeout: 20_000,
});

let refreshPromise: Promise<string | null> | null = null;

export async function refreshStorefrontSession(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ user: AuthUserSummary; accessToken: string }>(
        `${getApiBaseUrl()}/auth/refresh?portal=store`,
        {},
        { withCredentials: true, timeout: 15_000 },
      )
      .then((res) => {
        useCommerceStore.getState().setSession({
          user: res.data.user,
          accessToken: res.data.accessToken,
        });
        return res.data.accessToken;
      })
      .catch((err: AxiosError) => {
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          useCommerceStore.getState().clearSession();
        }
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export function extractStoreErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as {
    response?: { data?: { message?: string | string[] } };
    message?: string;
  };
  const apiMessage = axiosErr?.response?.data?.message;
  if (Array.isArray(apiMessage) && apiMessage.length > 0) {
    return apiMessage.join(', ');
  }
  if (typeof apiMessage === 'string' && apiMessage.trim().length > 0) {
    return apiMessage;
  }
  if (!axiosErr?.response && typeof axiosErr?.message === 'string' && axiosErr.message.trim().length > 0) {
    if (axiosErr.message === 'Network Error') {
      return 'Cannot reach the backend API server. Check NEXT_PUBLIC_API_URL and CORS settings.';
    }
    return axiosErr.message;
  }
  return fallback;
}

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (!config.baseURL) {
    config.baseURL = getApiBaseUrl();
  }
  const state = useCommerceStore.getState();
  config.headers = config.headers ?? {};

  if (state.guestSessionId) {
    config.headers['x-cart-session'] = state.guestSessionId;
  }

  const isAuthEndpoint =
    config.url?.includes('/auth/login') ||
    config.url?.includes('/auth/register') ||
    config.url?.includes('/auth/refresh');

  let token = state.accessToken;
  if (!token && state.user && !isAuthEndpoint) {
    token = await refreshStorefrontSession();
    if (!token) {
      return Promise.reject(new Error('Session could not be verified. Please sign in again.'));
    }
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      const newToken = await refreshStorefrontSession();
      if (newToken) {
        originalRequest.headers = originalRequest.headers ?? {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }
    }
    return Promise.reject(error);
  },
);
