import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans, Space_Grotesk } from 'next/font/google';
import type { ReactNode } from 'react';
import { CartDrawer } from '@/components/cart-drawer';
import { StorefrontProviders } from '@/components/providers';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader, type NavCategory } from '@/components/site-header';
import { serverFetch } from '@/lib/server-api';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SM Sports — Performance Sports Gear, Cricket Willow & Running Hardware',
  description:
    'Shop match-grade English willow bats, carbon-plated running shoes, outdoor packs, and training gear across India.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const categories = (await serverFetch<NavCategory[]>('/categories', { revalidate: 120 })) ?? [];

  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#F7F6F2] text-[#111815] antialiased">
        <StorefrontProviders>
          <SiteHeader categories={categories} />
          <main className="min-h-[75vh] overflow-x-clip">{children}</main>
          <SiteFooter />
          <CartDrawer />
        </StorefrontProviders>
      </body>
    </html>
  );
}
