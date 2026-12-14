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
      .catch(() => {
        useAdminAuthStore.getState().clearSession();
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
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
      if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  },
);
