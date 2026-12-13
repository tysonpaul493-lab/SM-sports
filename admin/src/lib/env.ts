export function getOptionalStorefrontUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/$/, '');
  }
  return process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : null;
}
