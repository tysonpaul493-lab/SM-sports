const SERVER_API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export async function serverFetch<T>(
  path: string,
  options: { revalidate?: number; noStore?: boolean } = {},
): Promise<T | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}${path}`, {
      ...(options.noStore
        ? { cache: 'no-store' as const }
        : { next: { revalidate: options.revalidate ?? 60 } }),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
