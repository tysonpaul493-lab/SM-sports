import type { NextConfig } from 'next';

const rawStore = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
const storefrontOrigin =
  rawStore && rawStore.startsWith('http')
    ? rawStore.replace(/\/$/, '')
    : process.env.NODE_ENV !== 'production'
      ? 'http://localhost:3000'
      : '';

const rawApi = process.env.NEXT_PUBLIC_API_URL?.trim();
const apiOrigin =
  rawApi && rawApi.startsWith('http')
    ? rawApi.replace(/\/api\/v1\/?$/, '')
    : process.env.NODE_ENV !== 'production'
      ? 'http://localhost:4000'
      : '';

const nextConfig: NextConfig = {
  ...(process.env.STANDALONE_BUILD === 'true' ? { output: 'standalone' as const } : {}),
  transpilePackages: ['@sm-sports/ui', '@sm-sports/shared', '@sm-sports/validation'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    const fallback = [];
    if (storefrontOrigin) {
      fallback.push({
        source: '/images/:path*',
        destination: `${storefrontOrigin}/images/:path*`,
      });
    }
    if (apiOrigin) {
      fallback.push({
        source: '/uploads/:path*',
        destination: `${apiOrigin}/uploads/:path*`,
      });
    }
    return { fallback };
  },
};

export default nextConfig;
