import type { NextConfig } from 'next';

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
    if (!apiOrigin) return { fallback: [] };
    return {
      fallback: [
        {
          source: '/uploads/:path*',
          destination: `${apiOrigin}/uploads/:path*`,
        },
      ],
    };
  },
};

export default nextConfig;
