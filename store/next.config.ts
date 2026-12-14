import * as path from 'node:path';
import type { NextConfig } from 'next';
import { loadLocalPublicEnv } from '@sm-sports/config/load-local-public-env';

const isVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL);
const monorepoRoot = path.join(__dirname, '..');
const localPublicEnv = loadLocalPublicEnv(monorepoRoot);

const nextConfig: NextConfig = {
  ...(Object.keys(localPublicEnv).length > 0 ? { env: localPublicEnv } : {}),
  ...(isVercel
    ? {}
    : {
        outputFileTracingRoot: monorepoRoot,
        turbopack: {
          root: monorepoRoot,
        },
      }),
  transpilePackages: ['@sm-sports/ui', '@sm-sports/shared', '@sm-sports/validation'],
  images: {
    unoptimized: false,
    remotePatterns: [
      { protocol: 'https', hostname: 'res.cloudinary.com' },
      { protocol: 'https', hostname: '**.cloudinary.com' },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
