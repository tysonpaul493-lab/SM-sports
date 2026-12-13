/* eslint-disable @typescript-eslint/no-explicit-any */
import { localClientRequest } from './local-engine';

export interface RequestOptions {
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

export const api = {
  get<T = any>(url: string, options?: RequestOptions): Promise<{ data: T }> {
    return localClientRequest<T>('GET', appendParams(url, options?.params));
  },
  post<T = any>(url: string, data?: any, options?: RequestOptions): Promise<{ data: T }> {
    return localClientRequest<T>('POST', appendParams(url, options?.params), data);
  },
  patch<T = any>(url: string, data?: any, options?: RequestOptions): Promise<{ data: T }> {
    return localClientRequest<T>('PATCH', appendParams(url, options?.params), data);
  },
  delete<T = any>(url: string, options?: RequestOptions): Promise<{ data: T }> {
    return localClientRequest<T>('DELETE', appendParams(url, options?.params));
  },
};
