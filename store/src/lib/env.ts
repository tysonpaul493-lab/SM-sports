const isProd = process.env.NODE_ENV === 'production';

export function getPublicApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  if (!isProd) {
    return 'http://localhost:4000/api/v1';
  }
  throw new Error(
    '[SM Sports Storefront] Missing required environment variable: NEXT_PUBLIC_API_URL',
  );
}

export function getOptionalAdminUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  return !isProd ? 'http://localhost:3001' : null;
}
