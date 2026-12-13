/* eslint-disable @typescript-eslint/no-explicit-any */
import { localAdminRequest } from './local-engine';

export interface AdminRequestOptions {
  headers?: Record<string, string>;
  responseType?: 'json' | 'blob';
  params?: Record<string, unknown>;
}

function appendParams(url: string, params?: Record<string, unknown>): string {
  if (!params) return url;
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const qs = sp.toString();
  if (!qs) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${qs}`;
}

export const adminApi = {
  get<T = any>(url: string, options?: AdminRequestOptions): Promise<{ data: T }> {
    return localAdminRequest<T>('GET', appendParams(url, options?.params));
  },
  post<T = any>(url: string, data?: any, options?: AdminRequestOptions): Promise<{ data: T }> {
    return localAdminRequest<T>('POST', appendParams(url, options?.params), data);
  },
  patch<T = any>(url: string, data?: any, options?: AdminRequestOptions): Promise<{ data: T }> {
    return localAdminRequest<T>('PATCH', appendParams(url, options?.params), data);
  },
  delete<T = any>(url: string, options?: AdminRequestOptions): Promise<{ data: T }> {
    return localAdminRequest<T>('DELETE', appendParams(url, options?.params));
  },
};
