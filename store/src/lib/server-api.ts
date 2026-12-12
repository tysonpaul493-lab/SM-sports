import { getPublicApiUrl } from '@/lib/env';

export async function serverFetch<T>(
  path: string,
  options: { revalidate?: number; noStore?: boolean } = {},
): Promise<T | null> {
  try {
    const baseUrl = getPublicApiUrl();
    const res = await fetch(`${baseUrl}${path}`, {
      ...(options.noStore
        ? { cache: 'no-store' as const }
        : { next: { revalidate: options.revalidate ?? 60 } }),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (err) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[SM Sports Storefront SSR]', (err as Error).message);
    }
    return null;
  }
}
