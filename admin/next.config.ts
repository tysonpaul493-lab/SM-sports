import type { NextConfig } from 'next';

const rawStore = process.env.NEXT_PUBLIC_STOREFRONT_URL?.trim();
const storefrontOrigin = (
  rawStore && rawStore.startsWith('http') ? rawStore : 'http://localhost:3000'
).replace(/\/$/, '');
const rawApi = process.env.NEXT_PUBLIC_API_URL?.trim();
const apiOrigin = (
  rawApi && rawApi.startsWith('http') ? rawApi : 'http://localhost:4000/api/v1'
).replace(/\/api\/v1\/?$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@sm-sports/ui', '@sm-sports/shared', '@sm-sports/validation'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      fallback: [
        {
          source: '/images/:path*',
          destination: `${storefrontOrigin}/images/:path*`,
        },
        {
          source: '/uploads/:path*',
          destination: `${apiOrigin}/uploads/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
