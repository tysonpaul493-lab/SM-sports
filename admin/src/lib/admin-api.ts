'use client';

import type { AuthUserSummary } from '@sm-sports/shared';
import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAdminAuthStore } from '@/store/admin-auth.store';
import { getApiBaseUrl } from './env';

export const adminApi = axios.create({
  withCredentials: true,
  timeout: 25_000,
});

let refreshPromise: Promise<string | null> | null = null;

export async function refreshAdminSession(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ user: AuthUserSummary; accessToken: string }>(
        `${getApiBaseUrl()}/auth/refresh?portal=admin`,
        {},
        { withCredentials: true, timeout: 15_000 },
      )
      .then((res) => {
        useAdminAuthStore.getState().setSession({
          user: res.data.user,
          accessToken: res.data.accessToken,
        });
        return res.data.accessToken;
      })
      .catch((err: AxiosError) => {
        const status = err.response?.status;
        if (status === 401 || status === 403) {
          useAdminAuthStore.getState().clearSession();
        }
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export function extractAdminErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as {
    response?: { data?: { message?: string | string[] } };
    code?: string;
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

adminApi.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (!config.baseURL) {
    config.baseURL = getApiBaseUrl();
  }
  const state = useAdminAuthStore.getState();
  config.headers = config.headers ?? {};

  const isAuthEndpoint =
    config.url?.includes('/auth/admin/login') || config.url?.includes('/auth/refresh');

  let token = state.accessToken;
  if (!token && state.user && !isAuthEndpoint) {
    token = await refreshAdminSession();
    if (!token) {
      if (
        !useAdminAuthStore.getState().user &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/login')
      ) {
        window.location.replace('/login');
      }
      return Promise.reject(new Error('Unable to refresh admin session.'));
    }
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

adminApi.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/admin/login') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      const newToken = await refreshAdminSession();
      if (newToken) {
        originalRequest.headers = originalRequest.headers ?? {};
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return adminApi(originalRequest);
      }
      if (
        !useAdminAuthStore.getState().user &&
        typeof window !== 'undefined' &&
        !window.location.pathname.startsWith('/login')
      ) {
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  },
);
