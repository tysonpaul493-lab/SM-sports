export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured && configured.length > 0) {
    const clean = configured.replace(/\/$/, '');
    const isStrictHostedProd =
      process.env.VERCEL_ENV === 'production' ||
      process.env.SM_STRICT_PROD_ENV === 'true' ||
      (typeof window !== 'undefined' && window.location.protocol === 'https:');

    if (isStrictHostedProd) {
      if (clean.includes('localhost') || clean.includes('127.0.0.1')) {
        throw new Error('NEXT_PUBLIC_API_URL cannot point to localhost in production.');
      }
      if (!clean.startsWith('https://')) {
        throw new Error('NEXT_PUBLIC_API_URL must use HTTPS in production.');
      }
    }
    return clean;
  }

  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:4000/api/v1';
  }

  throw new Error(
    'NEXT_PUBLIC_API_URL environment variable is required in production.',
  );
}

export function getOptionalAdminUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/$/, '');
  }
  return process.env.NODE_ENV !== 'production' ? 'http://localhost:3001' : null;
}

export function getOptionalStorefrontUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/$/, '');
  }
  return process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : null;
}
