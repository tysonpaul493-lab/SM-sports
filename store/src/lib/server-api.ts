import { getApiBaseUrl } from './env';

export interface ServerFetchOptions {
  revalidate?: number;
  noStore?: boolean;
}

export async function serverFetch<T>(
  path: string,
  options: ServerFetchOptions = {},
): Promise<T | null> {
  try {
    const base = getApiBaseUrl();
    const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
    const res = await fetch(url, {
      ...(options.noStore
        ? { cache: 'no-store' as const }
        : { next: { revalidate: options.revalidate ?? 30 } }),
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function serverFetchJson<T>(
  path: string,
  revalidateSeconds = 30,
): Promise<T | null> {
  return serverFetch<T>(path, { revalidate: revalidateSeconds });
}
