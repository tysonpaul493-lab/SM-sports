const isProd = process.env.NODE_ENV === 'production';

export function getAdminApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  if (!isProd) {
    return 'http://localhost:4000/api/v1';
  }
  throw new Error(
    '[SM Sports Admin] Missing required environment variable: NEXT_PUBLIC_API_URL',
  );
}

export function getOptionalStorefrontUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }
  return !isProd ? 'http://localhost:3000' : null;
}
