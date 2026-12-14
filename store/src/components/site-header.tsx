'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Heart,
  Menu,
  Scale,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatInr } from '@sm-sports/shared';
import { SmLogo } from '@sm-sports/ui';
import { api } from '@/lib/api';
import { useCart } from '@/hooks/use-cart';
import { useCommerceStore } from '@/store/commerce.store';

export interface NavCategory {
  id: string;
  name: string;
  slug: string;
  children?: Array<{ id: string; name: string; slug: string }>;
}

interface AutocompleteResult {
  products: Array<{
    id: string;
    name: string;
    slug: string;
    pricePaise: number;
    brandName: string;
    imageUrl: string | null;
  }>;
  categories: Array<{ id: string; name: string; slug: string }>;
  brands: Array<{ id: string; name: string; slug: string }>;
}

export function SiteHeader({ categories }: { categories: NavCategory[] }) {
  const router = useRouter();
  const { cart } = useCart();
  const user = useCommerceStore((s) => s.user);
  const compareCount = useCommerceStore((s) => s.compareList.length);
  const wishlistCount = useCommerceStore((s) => s.wishlistIds.length);
  const setWishlistIds = useCommerceStore((s) => s.setWishlistIds);
  const setCartOpen = useCommerceStore((s) => s.setCartOpen);

  const [activeCoupon, setActiveCoupon] = useState<{ code: string; title: string } | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    api
      .get<Array<{ code: string; title: string }>>('/coupons/active')
      .then((res) => {
        if (!cancelled && Array.isArray(res.data) && res.data.length > 0) {
          setActiveCoupon({ code: res.data[0]!.code, title: res.data[0]!.title });
        }
      })
      .catch(() => {
        // Ignore transient coupon promo banner fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setWishlistIds([]);
      return;
    }
    let cancelled = false;
    api
      .get<Array<{ productId: string }> | { items: Array<{ productId: string }> }>('/wishlist')
      .then((res) => {
        if (!cancelled) {
          const list = Array.isArray(res.data) ? res.data : (res.data.items ?? []);
          setWishlistIds(list.map((i) => i.productId));
        }
      })
      .catch(() => {
        // Ignore transient wishlist sync errors in header
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, setWishlistIds]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AutocompleteResult | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const { data } = await api.get<AutocompleteResult>(
          `/products/search/autocomplete?q=${encodeURIComponent(query.trim())}`,
        );
        setResults(data);
        setShowDropdown(true);
      } catch {
        setResults(null);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setShowDropdown(false);
    router.push(`/shop?q=${encodeURIComponent(query.trim())}`);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2DFD7] bg-[#F7F6F2]/95 backdrop-blur-md">
      <div className="bg-[#142E24] px-4 py-2 text-center text-xs font-medium tracking-wide text-[#F7F6F2]">
        {activeCoupon ? (
          <>
            Free Express Delivery across India above ₹1,999 · Use{' '}
            <span className="inline-block rounded-md bg-[#D95D39] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
              {activeCoupon.code}
            </span>{' '}
            · {activeCoupon.title}
          </>
        ) : (
          'Free Express Delivery across India above ₹1,999 · 100% Authorized Brands · GST Tax Invoices on Every Order'
        )}
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-6 sm:py-3.5 lg:px-8">
        <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-4">
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            className="rounded-full p-1.5 text-[#111815] hover:bg-[#EFECE6] sm:p-2 lg:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </motion.button>

          <Link href="/" className="shrink-0">
            <SmLogo subtitle="Pro Athletics" />
          </Link>

          <nav className="hidden items-center gap-0.5 lg:flex xl:gap-1">
            <div
              className="relative"
              onMouseEnter={() => setMegaOpen(true)}
              onMouseLeave={() => setMegaOpen(false)}
            >
              <Link
                href="/shop"
                className="flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-2 text-xs font-semibold text-[#111815] hover:bg-[#EFECE6] xl:px-3.5 xl:text-sm"
              >
                All Sports <ChevronDown className="h-3.5 w-3.5" />
              </Link>
              <AnimatePresence>
                {megaOpen && categories.length > 0 ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.98 }}
                    transition={{ duration: 0.18 }}
                    className="absolute left-0 top-full w-[min(760px,calc(100vw-2rem))] rounded-2xl border border-[#E2DFD7] bg-white p-6 shadow-2xl"
                  >
                    <div className="grid grid-cols-3 gap-5">
                      {categories.map((cat) => (
                        <div key={cat.id}>
                          <Link
                            href={`/category/${cat.slug}`}
                            onClick={() => setMegaOpen(false)}
                            className="text-xs font-extrabold uppercase tracking-wider text-[#142E24] hover:text-[#E85D2A]"
                          >
                            {cat.name}
                          </Link>
                          {cat.children && cat.children.length > 0 ? (
                            <ul className="mt-1.5 space-y-1">
                              {cat.children.map((sub) => (
                                <li key={sub.id}>
                                  <Link
                                    href={`/category/${sub.slug}`}
                                    onClick={() => setMegaOpen(false)}
                                    className="text-xs text-[#646C68] hover:text-[#111815]"
                                  >
                                    {sub.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            {categories.slice(0, 6).map((cat, idx) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className={`whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-semibold text-[#111815] transition hover:bg-[#EFECE6] xl:px-2.5 xl:text-sm ${
                  idx >= 4 ? 'hidden xl:inline-block' : ''
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </nav>
        </div>

        {/* PostgreSQL Full-Text Autocomplete Search */}
        <div className="relative hidden min-w-0 max-w-[155px] flex-1 md:block xl:max-w-xs">
          <form onSubmit={handleSearchSubmit}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646C68]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results && setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                placeholder="Search gear..."
                className="h-10 w-full rounded-full border border-[#D4D0C7] bg-white pl-10 pr-4 text-sm text-[#111815] placeholder:text-[#7D8580] focus:border-[#142E24] focus:outline-none"
              />
            </div>
          </form>

          <AnimatePresence>
            {showDropdown && results ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="absolute left-0 right-0 top-12 z-50 rounded-2xl border border-[#E2DFD7] bg-white p-4 shadow-2xl"
              >
                {results.products.length === 0 &&
                results.categories.length === 0 &&
                results.brands.length === 0 ? (
                  <p className="text-xs text-[#646C68]">No gear found for &ldquo;{query}&rdquo;</p>
                ) : (
                  <div className="space-y-3">
                    {results.categories.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 border-b border-[#EFECE6] pb-2">
                        {results.categories.slice(0, 4).map((c) => (
                          <Link
                            key={c.id}
                            href={`/category/${c.slug}`}
                            onClick={() => setShowDropdown(false)}
                            className="rounded-full bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#142E24] hover:bg-[#142E24] hover:text-white"
                          >
                            {c.name}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                    {results.brands.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 border-b border-[#EFECE6] pb-2">
                        {results.brands.slice(0, 4).map((b) => (
                          <Link
                            key={b.id}
                            href={`/brands/${b.slug}`}
                            onClick={() => setShowDropdown(false)}
                            className="rounded-full border border-[#D4D0C7] px-2.5 py-1 text-[11px] font-semibold text-[#454D49] hover:border-[#142E24]"
                          >
                            Brand: {b.name}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                    {results.products.slice(0, 5).map((p) => (
                      <Link
                        key={p.id}
                        href={`/products/${p.slug}`}
                        onClick={() => setShowDropdown(false)}
                        className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-[#F7F6F2]"
                      >
                        <img
                          src={p.imageUrl || '/images/product-placeholder.svg'}
                          alt={p.name}
                          className="h-10 w-10 rounded-lg bg-[#F4F2EC] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#111815]">{p.name}</p>
                          <p className="text-[11px] text-[#646C68]">{p.brandName}</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#142E24]">
                          {formatInr(p.pricePaise)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Action Icons */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <motion.div whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }} className="hidden sm:block">
            <Link
              href="/compare"
              aria-label="Compare products"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#111815] hover:bg-[#EFECE6] sm:h-10 sm:w-10"
            >
              <Scale className="h-4 w-4" />
              {compareCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#142E24] text-[10px] font-bold text-white">
                  {compareCount}
                </span>
              ) : null}
            </Link>
          </motion.div>

          <motion.div whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}>
            <Link
              href="/account/wishlist"
              aria-label="Wishlist"
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#111815] hover:bg-[#EFECE6] sm:h-10 sm:w-10"
            >
              <Heart className="h-4 w-4" />
              {wishlistCount > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D95D39] text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              ) : null}
            </Link>
          </motion.div>

          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} className="shrink-0">
            <Link
              href={user ? '/account' : '/account/login'}
              aria-label={user ? user.firstName : 'Sign In'}
              className="flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#D4D0C7] bg-white px-2.5 text-xs font-bold text-[#111815] transition-colors hover:border-[#142E24] sm:h-auto sm:px-3.5 sm:py-2"
            >
              <User className="h-4 w-4 shrink-0 text-[#142E24]" />
              <span className="hidden whitespace-nowrap sm:inline">{user ? user.firstName : 'Sign In'}</span>
            </Link>
          </motion.div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.04, y: -1 }}
            whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 450, damping: 22 }}
            onClick={() => setCartOpen(true)}
            aria-label="Open cart"
            className="btn-sheen relative flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#142E24] px-3 text-xs font-bold text-white transition-colors hover:bg-[#D95D39] sm:h-auto sm:gap-2 sm:px-4 sm:py-2 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="hidden sm:inline">Bag</span>
            <motion.span
              key={cart?.itemCount ?? 0}
              initial={{ scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="rounded-full bg-white/20 px-1.5 py-0.5 font-mono text-[11px]"
            >
              {cart?.itemCount ?? 0}
            </motion.span>
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-[#E2DFD7] bg-white px-4 py-4 lg:hidden"
          >
            <form onSubmit={handleSearchSubmit} className="mb-4">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search all sports gear..."
                className="h-10 w-full rounded-full border border-[#D4D0C7] px-4 text-sm"
              />
            </form>
            <div className="mb-3 flex flex-wrap gap-2">
              <Link
                href="/shop"
                onClick={() => setMobileOpen(false)}
                className="rounded-full bg-[#142E24] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                All Products
              </Link>
              <Link
                href="/compare"
                onClick={() => setMobileOpen(false)}
                className="rounded-full border border-[#D4D0C7] px-3.5 py-1.5 text-xs font-bold text-[#142E24]"
              >
                Compare ({compareCount})
              </Link>
              <Link
                href={user ? '/account' : '/account/login'}
                onClick={() => setMobileOpen(false)}
                className="rounded-full border border-[#D4D0C7] px-3.5 py-1.5 text-xs font-bold text-[#142E24]"
              >
                {user ? 'My Account' : 'Sign In'}
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/category/${cat.slug}`}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[#F7F6F2] px-3 py-2 text-xs font-bold text-[#142E24]"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
