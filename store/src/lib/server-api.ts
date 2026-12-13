import { localServerQuery } from './local-engine';

export async function serverFetch<T>(
  path: string,
  _options?: { revalidate?: number; noStore?: boolean },
): Promise<T | null> {
  return localServerQuery<T>(path);
}
