import { Suspense } from 'react';
import { ShopCatalog } from '@/components/shop/shop-catalog';
import type { ProductCardItem } from '@/components/product-card';
import { serverFetch } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function CategoryPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await props.params;
  const raw = await props.searchParams;
  const qs = new URLSearchParams();
  qs.set('category', slug);
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'string' && v && k !== 'category') qs.set(k, v);
  }

  const [catInfo, catalog, categories, brands] = await Promise.all([
    serverFetch<{ name: string; description?: string }>(`/categories/${slug}`, { revalidate: 120 }),
    serverFetch<{
      items: ProductCardItem[];
      facets?: { sizes: string[]; colors: string[] };
      meta: { total: number; page: number; limit: number; totalPages: number };
    }>(`/products?${qs.toString()}`, { noStore: true }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/categories', { revalidate: 120 }),
    serverFetch<Array<{ id: string; name: string; slug: string }>>('/brands', { revalidate: 120 }),
  ]);

  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Loading category...</div>}>
      <ShopCatalog
        title={catInfo?.name ?? slug.replace(/-/g, ' ').toUpperCase()}
        lockedCategorySlug={slug}
        products={catalog?.items ?? []}
        facets={catalog?.facets}
        meta={catalog?.meta ?? { total: 0, page: 1, limit: 12, totalPages: 1 }}
        categories={categories ?? []}
        brands={brands ?? []}
      />
    </Suspense>
  );
}
