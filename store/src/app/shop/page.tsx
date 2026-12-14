import Link from 'next/link';
import { Suspense } from 'react';
import { ShopCatalog } from '@/components/shop/shop-catalog';
import type { ProductCardItem } from '@/components/product-card';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function ShopPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await props.searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v) qs.set(k, v);
  }

  const [catalog, categories, brands] = await Promise.all([
    serverFetch<{
      items: ProductCardItem[];
      facets?: { sizes: string[]; colors: string[] };
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>(`/products?${qs.toString()}`, { noStore: true }),
    serverFetch<Array<{ id: string; name: string; slug: string; children?: Array<{ id: string; name: string; slug: string }> }>>('/categories', { revalidate: 120 }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/brands', { revalidate: 120 }),
  ]);

  if (!catalog) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-sm text-[#111815]">
          <p className="font-bold">Unable to load products right now.</p>
          <p className="mt-2 text-xs text-[#646C68]">
            Please ensure the backend API is running and{' '}
            <code>NEXT_PUBLIC_API_URL</code> is configured.
          </p>
          <Link
            href="/shop"
            className="mt-4 inline-flex rounded-full bg-[#142E24] px-5 py-2 text-xs font-bold text-white"
          >
            Retry
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading gear...</div>}>
      <ShopCatalog
        title="All Performance Sports Gear"
        products={catalog?.items ?? []}
        facets={catalog?.facets}
        meta={catalog?.meta ?? { total: 0, page: 1, limit: 12, totalPages: 1 }}
        categories={categories ?? []}
        brands={brands ?? []}
      />
    </Suspense>
  );
}
