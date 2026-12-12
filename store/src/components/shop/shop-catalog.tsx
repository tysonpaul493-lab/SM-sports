'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Filter, SlidersHorizontal, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { MotionItem, MotionPage, MotionStagger } from '@sm-sports/ui';
import { ProductCard, type ProductCardItem } from '@/components/product-card';

interface FilterCategory {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

interface FilterBrand {
  id: string;
  name: string;
  slug: string;
}

export function ShopCatalog({
  products,
  meta,
  categories,
  brands,
  title,
  lockedCategorySlug,
  lockedBrandSlug,
}: {
  products: ProductCardItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  categories: FilterCategory[];
  brands: FilterBrand[];
  title: string;
  lockedCategorySlug?: string;
  lockedBrandSlug?: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const [mobileFilters, setMobileFilters] = useState(false);

  const activeCategory = lockedCategorySlug ?? sp.get('category') ?? '';
  const activeBrand = lockedBrandSlug ?? sp.get('brand') ?? '';
  const activeSort = sp.get('sort') ?? 'newest';
  const activeSize = sp.get('size') ?? '';
  const activeColor = sp.get('color') ?? '';
  const activeRating = sp.get('minRating') ?? '';
  const activeInStock = sp.get('inStock') === 'true';
  const activeMaxPrice = sp.get('maxPrice') ?? '';
  const activeQ = sp.get('q') ?? '';

  function updateParam(key: string, value: string | null) {
    const next = new URLSearchParams(sp.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete('page');
    const base = lockedCategorySlug
      ? `/category/${lockedCategorySlug}`
      : lockedBrandSlug
        ? `/brands/${lockedBrandSlug}`
        : '/shop';
    const qs = next.toString();
    router.push(qs ? `${base}?${qs}` : base);
  }

  function clearFilters() {
    const base = lockedCategorySlug
      ? `/category/${lockedCategorySlug}`
      : lockedBrandSlug
        ? `/brands/${lockedBrandSlug}`
        : '/shop';
    router.push(base);
  }

  const filterPanel = (
    <div className="space-y-6 rounded-2xl border border-[#E2DFD7] bg-white p-5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-extrabold text-[#111815]">
          <SlidersHorizontal className="h-4 w-4 text-[#142E24]" /> Filters
        </span>
        <motion.button
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          type="button"
          onClick={clearFilters}
          className="text-xs font-semibold text-[#E85D2A] hover:underline cursor-pointer"
        >
          Reset All
        </motion.button>
      </div>

      {/* Availability */}
      <label className="flex items-center gap-2.5 text-xs font-semibold text-[#111815] cursor-pointer">
        <input
          type="checkbox"
          checked={activeInStock}
          onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : null)}
          className="h-4 w-4 accent-[#142E24]"
        />
        In Stock Only
      </label>

      {/* Categories */}
      {!lockedCategorySlug ? (
        <div>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
            Category
          </p>
          <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => updateParam('category', null)}
              className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer ${
                !activeCategory ? 'bg-[#142E24] text-white' : 'text-[#111815] hover:bg-[#EFECE6]'
              }`}
            >
              All Categories
            </button>
            {categories.map((c) => (
              <div key={c.id}>
                <button
                  type="button"
                  onClick={() => updateParam('category', c.slug)}
                  className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer ${
                    activeCategory === c.slug
                      ? 'bg-[#142E24] text-white'
                      : 'text-[#111815] hover:bg-[#EFECE6]'
                  }`}
                >
                  {c.name}
                </button>
                {c.children?.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => updateParam('category', sub.slug)}
                    className={`block w-full rounded-lg py-1 pl-5 pr-2 text-left text-[11px] cursor-pointer ${
                      activeCategory === sub.slug
                        ? 'font-bold text-[#E85D2A]'
                        : 'text-[#646C68] hover:text-[#111815]'
                    }`}
                  >
                    {sub.name}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Brands */}
      {!lockedBrandSlug ? (
        <div>
          <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
            Brand
          </p>
          <div className="space-y-1">
            {brands.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() =>
                  updateParam('brand', activeBrand === b.slug ? null : b.slug)
                }
                className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer ${
                  activeBrand === b.slug
                    ? 'bg-[#142E24] text-white'
                    : 'text-[#111815] hover:bg-[#EFECE6]'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Max Price */}
      <div>
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
          Price Ceiling
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: 'Under ₹5,000', val: '500000' },
            { label: 'Under ₹10,000', val: '1000000' },
            { label: 'Under ₹20,000', val: '2000000' },
          ].map((opt) => (
            <button
              key={opt.val}
              type="button"
              onClick={() =>
                updateParam('maxPrice', activeMaxPrice === opt.val ? null : opt.val)
              }
              className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                activeMaxPrice === opt.val
                  ? 'bg-[#E85D2A] text-white'
                  : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Size & Color */}
      <div>
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
          Size
        </p>
        <div className="flex flex-wrap gap-1.5">
          {['SH', 'LH', 'UK 7', 'UK 8', 'UK 9', 'Size 5', '35L', 'M', 'L', '24 kg'].map((sz) => (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.94 }}
              key={sz}
              type="button"
              onClick={() => updateParam('size', activeSize === sz ? null : sz)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                activeSize === sz
                  ? 'border-[#142E24] bg-[#142E24] text-white'
                  : 'border-[#D4D0C7] bg-white text-[#111815]'
              }`}
            >
              {sz}
            </motion.button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
          Color
        </p>
        <div className="flex flex-wrap gap-1.5">
          {['Royal Blue', 'Crisp White', 'Classic White', 'Black Rust', 'Matte Obsidian'].map(
            (clr) => (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.94 }}
                key={clr}
                type="button"
                onClick={() => updateParam('color', activeColor === clr ? null : clr)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  activeColor === clr
                    ? 'border-[#142E24] bg-[#142E24] text-white'
                    : 'border-[#D4D0C7] bg-white text-[#111815]'
                }`}
              >
                {clr}
              </motion.button>
            ),
          )}
        </div>
      </div>

      {/* Rating */}
      <div>
        <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
          Minimum Rating
        </p>
        <div className="flex gap-2">
          {['4', '4.5'].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => updateParam('minRating', activeRating === r ? null : r)}
              className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                activeRating === r
                  ? 'bg-[#142E24] text-white'
                  : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {r}★ &amp; Up
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <MotionPage className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E2DFD7] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
            SM Sports Catalog
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
            {activeQ ? `Search: "${activeQ}"` : title}
          </h1>
          <p className="mt-1 text-xs text-[#646C68]">
            Showing {products.length} of {meta.total} products
          </p>
        </div>

        <div className="flex items-center gap-3">
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={() => setMobileFilters(!mobileFilters)}
            className="inline-flex items-center gap-2 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold lg:hidden cursor-pointer"
          >
            <Filter className="h-3.5 w-3.5" /> Filters
          </motion.button>

          <select
            value={activeSort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort products"
            className="h-10 rounded-full border border-[#D4D0C7] bg-white px-4 text-xs font-bold text-[#111815] focus:border-[#142E24] focus:outline-none"
          >
            <option value="newest">Sort: Newest Drops</option>
            <option value="best_seller">Sort: Best Sellers</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Customer Rating</option>
          </select>
        </div>
      </div>

      <AnimatePresence>
        {mobileFilters ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 overflow-y-auto bg-black/40 p-4 lg:hidden"
          >
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12 }}
              className="mx-auto max-w-sm rounded-2xl bg-[#F7F6F2] p-4"
            >
              <div className="mb-3 flex justify-end">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => setMobileFilters(false)}
                  className="rounded-full bg-white p-2 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </motion.button>
              </div>
              {filterPanel}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">{filterPanel}</aside>

        <div>
          {products.length === 0 ? (
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-12 text-center">
              <p className="text-base font-bold text-[#111815]">
                No matching sports gear found
              </p>
              <p className="mt-1 text-xs text-[#646C68]">
                Try removing one or more filters to view available products.
              </p>
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                Clear Filters
              </motion.button>
            </div>
          ) : (
            <MotionStagger className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((p) => (
                <MotionItem key={p.id}>
                  <ProductCard product={p} />
                </MotionItem>
              ))}
            </MotionStagger>
          )}

          {meta.totalPages > 1 ? (
            <div className="mt-10 flex items-center justify-center gap-2">
              {Array.from({ length: meta.totalPages }).map((_, i) => {
                const pageNum = i + 1;
                return (
                  <motion.button
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.92 }}
                    key={pageNum}
                    type="button"
                    onClick={() => updateParam('page', String(pageNum))}
                    className={`h-9 w-9 rounded-full font-mono text-xs font-bold cursor-pointer ${
                      meta.page === pageNum
                        ? 'bg-[#142E24] text-white'
                        : 'border border-[#D4D0C7] bg-white text-[#111815]'
                    }`}
                  >
                    {pageNum}
                  </motion.button>
                );
              })}
            </div>
          ) : null}
        </div>
      </div>
    </MotionPage>
  );
}
