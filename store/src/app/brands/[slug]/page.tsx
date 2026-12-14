import { Suspense } from 'react';
import { ShopCatalog } from '@/components/shop/shop-catalog';
import type { ProductCardItem } from '@/components/product-card';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function BrandPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await props.params;
  const raw = await props.searchParams;
  const qs = new URLSearchParams();
  qs.set('brand', slug);
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v && k !== 'brand') qs.set(k, v);
  }

  const [catalog, categories, brands] = await Promise.all([
    serverFetch<{
      items: ProductCardItem[];
      facets?: { sizes: string[]; colors: string[] };
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>(`/products?${qs.toString()}`, { noStore: true }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/categories', { revalidate: 120 }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/brands', { revalidate: 120 }),
  ]);

  const matchedBrand = brands?.find((b) => b.slug === slug);

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading brand...</div>}>
      <ShopCatalog
        title={matchedBrand?.name ?? slug.replace(/-/g, ' ').toUpperCase()}
        lockedBrandSlug={slug}
        products={catalog?.items ?? []}
        facets={catalog?.facets}
        meta={catalog?.meta ?? { total: 0, page: 1, limit: 12, totalPages: 1 }}
        categories={categories ?? []}
        brands={brands ?? []}
      />
    </Suspense>
  );
}
