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
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>(`/products?${qs.toString()}`, { noStore: true }),
    serverFetch<Array<{ id: string; name: string; slug: string; children?: Array<{ id: string; name: string; slug: string }> }>>('/categories', { revalidate: 120 }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/brands', { revalidate: 120 }),
  ]);

  if (!catalog && !categories) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950">
          <p className="font-bold">Catalog API connection unavailable.</p>
          <p className="mt-1 text-xs text-amber-800">
            Ensure <code className="font-mono font-semibold">NEXT_PUBLIC_API_URL</code> points to your running NestJS API and PostgreSQL database.
          </p>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading gear...</div>}>
      <ShopCatalog
        title="All Performance Sports Gear"
        products={catalog?.items ?? []}
        meta={catalog?.meta ?? { total: 0, page: 1, limit: 12, totalPages: 1 }}
        categories={categories ?? []}
        brands={brands ?? []}
      />
    </Suspense>
  );
}
