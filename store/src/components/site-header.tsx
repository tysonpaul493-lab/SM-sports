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
  const setCartOpen = useCommerceStore((s) => s.setCartOpen);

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
        Free Express Delivery across India above ₹1,999 · Use{' '}
        <span className="inline-block rounded-md bg-[#D95D39] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
          PLAY15
        </span>{' '}
        for 15% Off Pro Gear · GST Tax Invoices on Every Order
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex shrink-0 items-center gap-4">
          <motion.button
            type="button"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            className="rounded-full p-2 text-[#111815] hover:bg-[#EFECE6] lg:hidden cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </motion.button>

          <Link href="/" className="shrink-0">
            <SmLogo subtitle="Pro Athletics" />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            <div
              className="relative"
              onMouseEnter={() => setMegaOpen(true)}
              onMouseLeave={() => setMegaOpen(false)}
            >
              <Link
                href="/shop"
                className="flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold text-[#111815] hover:bg-[#EFECE6]"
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
                    className="absolute left-0 top-full w-[760px] rounded-2xl border border-[#E2DFD7] bg-white p-6 shadow-2xl"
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

            {['cricket', 'running', 'football', 'badminton', 'outdoor', 'gym'].map(
              (slug) => (
                <Link
                  key={slug}
                  href={`/category/${slug}`}
                  className="rounded-full px-2.5 py-1.5 text-sm font-semibold capitalize text-[#111815] transition hover:bg-[#EFECE6]"
                >
                  {slug}
                </Link>
              ),
            )}
          </nav>
        </div>

        {/* Meilisearch Autocomplete Search */}
        <div className="relative hidden min-w-[200px] flex-1 max-w-xs md:block">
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
                    {results.products.slice(0, 5).map((p) => (
                      <Link
                        key={p.id}
                        href={`/products/${p.slug}`}
                        className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-[#F7F6F2]"
                      >
                        <img
                          src={p.imageUrl ?? '/images/campus-cr-guide-1.webp'}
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
        <div className="flex items-center gap-1.5">
          <motion.div whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.94 }}>
            <Link
              href="/compare"
              aria-label="Compare products"
              className="relative flex h-10 w-10 items-center justify-center rounded-full text-[#111815] hover:bg-[#EFECE6]"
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
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#111815] hover:bg-[#EFECE6]"
            >
              <Heart className="h-4 w-4" />
            </Link>
          </motion.div>

          <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.96 }} className="shrink-0">
            <Link
              href={user ? '/account' : '/account/login'}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-[#D4D0C7] bg-white px-3.5 py-2 text-xs font-bold text-[#111815] transition-colors hover:border-[#142E24]"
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
            className="btn-sheen relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#D95D39] cursor-pointer"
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
