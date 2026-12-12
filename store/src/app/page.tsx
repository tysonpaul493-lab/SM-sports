import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Truck,
} from 'lucide-react';
import { MotionItem, MotionPage, MotionSection, MotionStagger } from '@sm-sports/ui';
import { HeroSlider, type HeroBannerItem } from '@/components/home/hero-slider';
import { NewsletterForm } from '@/components/home/newsletter-form';
import { ProductCard, type ProductCardItem } from '@/components/product-card';
import { serverFetch } from '@/lib/server-api';
import { formatInr } from '@sm-sports/shared';

interface HomepageCmsBundle {
  banners: Array<HeroBannerItem & { placement: string }>;
  articles: Array<{
    id: string;
    title: string;
    slug: string;
    excerpt: string;
    coverImage: string;
    categoryTag: string;
    authorName: string;
    readMinutes: number;
  }>;
  testimonials: Array<{
    id: string;
    authorName: string;
    authorRole: string;
    sport: string;
    quote: string;
    rating: number;
  }>;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  isFeatured: boolean;
}

interface BrandItem {
  id: string;
  name: string;
  slug: string;
  country?: string | null;
  description?: string | null;
}

interface CouponItem {
  code: string;
  title: string;
  description?: string | null;
  minOrderPaise: number;
}

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [cms, categories, brands, coupons, trending, bestSellers, newArrivals] =
    await Promise.all([
      serverFetch<HomepageCmsBundle>('/cms/homepage', { revalidate: 60 }),
      serverFetch<CategoryItem[]>('/categories', { revalidate: 120 }),
      serverFetch<BrandItem[]>('/brands', { revalidate: 120 }),
      serverFetch<CouponItem[]>('/coupons/active', { revalidate: 60 }),
      serverFetch<{ items: ProductCardItem[] }>('/products?trending=true&limit=4', {
        revalidate: 60,
      }),
      serverFetch<{ items: ProductCardItem[] }>('/products?bestSeller=true&limit=4', {
        revalidate: 60,
      }),
      serverFetch<{ items: ProductCardItem[] }>('/products?newArrival=true&limit=4', {
        revalidate: 60,
      }),
    ]);

  const heroBanners = (cms?.banners ?? []).filter((b) => b.placement === 'HERO_SLIDER');
  const campaignBanners = (cms?.banners ?? []).filter(
    (b) => b.placement === 'CAMPAIGN_TOP',
  );

  const apiOffline = !cms && !categories;

  return (
    <MotionPage className="space-y-16 pb-20">
      {apiOffline ? (
        <div className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950">
            <p className="font-bold">Store catalog service is currently unreachable.</p>
            <p className="mt-1 text-xs text-amber-800">
              Verify <code className="font-mono font-semibold">NEXT_PUBLIC_API_URL</code> and ensure the SM Sports API server is online.
            </p>
          </div>
        </div>
      ) : null}

      {/* 1. Hero Slider */}
      <HeroSlider banners={heroBanners} />

      {/* Live Kinetic Indian Brands Marquee Ticker */}
      <div className="overflow-hidden border-y border-[#E2DFD7] bg-[#142E24] py-3 text-white">
        <div className="animate-marquee flex items-center gap-10 whitespace-nowrap text-xs font-bold uppercase tracking-[0.22em]">
          {[
            'SG CRICKET MEERUT',
            'SS TON WILLOW',
            'NIVIA SPORTS JALANDHAR',
            'CAMPUS RUNNING INDIA',
            'BOLDFIT STUDIO GEAR',
            'FIREFOX 29T BIKES',
            'PLAY15 EXTRA 15% OFF',
            'GST INVOICE ON EVERY ORDER',
            'SG CRICKET MEERUT',
            'SS TON WILLOW',
            'NIVIA SPORTS JALANDHAR',
            'CAMPUS RUNNING INDIA',
            'BOLDFIT STUDIO GEAR',
            'FIREFOX 29T BIKES',
            'PLAY15 EXTRA 15% OFF',
            'GST INVOICE ON EVERY ORDER',
          ].map((item, idx) => (
            <span key={`${item}-${idx}`} className="flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-[#D95D39]" />
              <span className={idx % 2 === 0 ? 'text-[#E6D5B8]' : 'text-white/90'}>
                {item}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* Trust Strip */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-4">
          {[
            { icon: Truck, title: 'Free Express Shipping', sub: 'Orders above ₹1,999' },
            { icon: ShieldCheck, title: '100% Authentic Gear', sub: 'Authorized brand stock' },
            { icon: Award, title: 'GST Tax Invoicing', sub: 'Instant PDF download' },
            { icon: CheckCircle2, title: '14-Day Easy Returns', sub: 'Doorstep pickup' },
          ].map((item) => (
            <div key={item.title} className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFECE6] text-[#142E24]">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-[#111815]">{item.title}</p>
                <p className="text-[11px] text-[#646C68]">{item.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </MotionSection>

      {/* 2. Featured Categories (All 15 Sports) */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
              Explore By Discipline
            </p>
            <h2 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-[#111815]">
              Gear Up Across 15 Sports
            </h2>
          </div>
          <Link
            href="/shop"
            className="btn-sheen group inline-flex items-center gap-1.5 rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#D95D39]"
          >
            View All Gear{' '}
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
          </Link>
        </div>

        <MotionStagger className="mt-7 grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-5">
          {(categories ?? []).slice(0, 15).map((cat) => (
            <MotionItem key={cat.id}>
              <Link
                href={`/category/${cat.slug}`}
                className="group flex items-center gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#142E24] hover:shadow-md active:scale-[0.98]"
              >
                <img
                  src={cat.imageUrl ?? '/images/campus-cr-guide-1.webp'}
                  alt={cat.name}
                  className="h-12 w-12 shrink-0 rounded-xl bg-[#F4F2EC] object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#111815] group-hover:text-[#142E24]">
                    {cat.name}
                  </p>
                  <p className="text-[11px] text-[#646C68]">Shop now →</p>
                </div>
              </Link>
            </MotionItem>
          ))}
        </MotionStagger>
      </MotionSection>

      {/* 3. Campaign Banner */}
      {campaignBanners.length > 0 ? (
        <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-[#142E24] p-8 text-white shadow-xl sm:p-10 lg:p-12">
            <div className="pointer-events-none absolute -right-12 -top-12 h-64 w-64 rounded-full bg-[#D95D39]/15 blur-3xl" />
            <div className="relative z-10 grid items-center gap-8 md:grid-cols-[1fr_auto]">
              <div className="max-w-2xl">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D95D39] px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow">
                  <Tag className="h-3 w-3" /> {campaignBanners[0]!.badgeText ?? 'SEASON OFFER'}
                </span>
                <h2 className="mt-3 font-[var(--font-display)] text-2xl font-extrabold sm:text-4xl">
                  {campaignBanners[0]!.title}
                </h2>
                <p className="mt-2 text-sm text-[#D8DDD9]">
                  {campaignBanners[0]!.subtitle}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={campaignBanners[0]!.ctaLink ?? '/shop'}
                    className="btn-sheen inline-flex items-center gap-2 rounded-full bg-[#F7F6F2] px-7 py-3.5 text-sm font-extrabold text-[#142E24] shadow-lg hover:bg-white"
                  >
                    {campaignBanners[0]!.ctaText ?? 'Shop Offer'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/shop?category=cricket"
                    className="btn-sheen inline-flex items-center rounded-full border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white hover:bg-[#D95D39] hover:border-[#D95D39]"
                  >
                    Shop Cricket Gear
                  </Link>
                </div>
              </div>
              {campaignBanners[0]!.imageUrl ? (
                <div className="hidden overflow-hidden rounded-2xl border border-white/20 shadow-2xl md:block">
                  <img
                    src={campaignBanners[0]!.imageUrl}
                    alt={campaignBanners[0]!.title}
                    className="h-48 w-64 object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </MotionSection>
      ) : null}

      {/* 4. Trending Products */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
              <Flame className="h-3.5 w-3.5" /> Trending Now
            </p>
            <h2 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-[#111815]">
              Most Wanted Field &amp; Track Gear
            </h2>
          </div>
          <Link
            href="/shop?trending=true"
            className="btn-sheen rounded-full border border-[#D4D0C7] bg-white px-4 py-1.5 text-xs font-bold text-[#142E24] hover:border-[#142E24] hover:bg-[#142E24] hover:text-white"
          >
            See All →
          </Link>
        </div>
        <MotionStagger className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(trending?.items ?? []).map((p) => (
            <MotionItem key={p.id}>
              <ProductCard product={p} />
            </MotionItem>
          ))}
        </MotionStagger>
      </MotionSection>

      {/* 5. Best Sellers */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#142E24]">
              Athlete Favorites
            </p>
            <h2 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-[#111815]">
              Championship Best Sellers
            </h2>
          </div>
          <Link
            href="/shop?bestSeller=true"
            className="btn-sheen rounded-full bg-[#EFECE6] px-4 py-1.5 text-xs font-bold text-[#142E24] hover:bg-[#142E24] hover:text-white"
          >
            Shop Best Sellers →
          </Link>
        </div>
        <MotionStagger className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(bestSellers?.items ?? []).map((p) => (
            <MotionItem key={p.id}>
              <ProductCard product={p} />
            </MotionItem>
          ))}
        </MotionStagger>
      </MotionSection>

      {/* 6. New Arrivals */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
              <Sparkles className="h-3.5 w-3.5" /> Fresh Drop
            </p>
            <h2 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold tracking-tight text-[#111815]">
              2026 New Arrivals
            </h2>
          </div>
          <Link
            href="/shop?newArrival=true"
            className="btn-sheen rounded-full bg-[#142E24] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#D95D39]"
          >
            Explore Drops →
          </Link>
        </div>
        <MotionStagger className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {(newArrivals?.items ?? []).map((p) => (
            <MotionItem key={p.id}>
              <ProductCard product={p} />
            </MotionItem>
          ))}
        </MotionStagger>
      </MotionSection>

      {/* 7. Special Offers / Coupons */}
      {coupons && coupons.length > 0 ? (
        <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-[#E2DFD7] bg-[#EFECE6] p-8 sm:p-10">
            <h2 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
              Special Offers &amp; Active Promo Codes
            </h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {coupons.map((c) => (
                <div
                  key={c.code}
                  className="flex flex-col justify-between rounded-2xl border border-[#D4D0C7] bg-white p-5"
                >
                  <div>
                    <span className="inline-block rounded-lg bg-[#142E24] px-3 py-1 font-mono text-xs font-extrabold tracking-widest text-white">
                      {c.code}
                    </span>
                    <h3 className="mt-3 text-base font-bold text-[#111815]">{c.title}</h3>
                    <p className="mt-1 text-xs text-[#646C68]">{c.description}</p>
                  </div>
                  <p className="mt-4 text-[11px] font-semibold text-[#E85D2A]">
                    Min. order {formatInr(c.minOrderPaise)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </MotionSection>
      ) : null}

      {/* 8. Featured Brands */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <h2 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
          Featured Indian Sporting Brands
        </h2>
        <MotionStagger className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {(brands ?? []).slice(0, 6).map((b) => (
            <MotionItem key={b.id}>
              <Link
                href={`/brands/${b.slug}`}
                className="block h-full rounded-2xl border border-[#E2DFD7] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#142E24] hover:shadow-md active:scale-[0.98]"
              >
                <p className="font-[var(--font-display)] text-lg font-extrabold text-[#142E24]">
                  {b.name}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#E85D2A]">
                  {b.country ?? 'India Pro'}
                </p>
                <p className="mt-2 line-clamp-2 text-xs text-[#646C68]">{b.description}</p>
              </Link>
            </MotionItem>
          ))}
        </MotionStagger>
      </MotionSection>

      {/* 9. Customer Testimonials */}
      {cms?.testimonials && cms.testimonials.length > 0 ? (
        <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
            Trusted By Competitors &amp; Clubs
          </h2>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {cms.testimonials.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2DFD7] bg-white p-6"
              >
                <div>
                  <div className="flex gap-1 text-[#E85D2A]">
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-[#111815]">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>
                <div className="mt-6 border-t border-[#EFECE6] pt-4">
                  <p className="text-sm font-bold text-[#142E24]">{t.authorName}</p>
                  <p className="text-xs text-[#646C68]">
                    {t.authorRole} · {t.sport}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </MotionSection>
      ) : null}

      {/* 10. Sports Articles / Journal */}
      {cms?.articles && cms.articles.length > 0 ? (
        <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
                SM Training Journal
              </p>
              <h2 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
                Field Guides &amp; Gear Science
              </h2>
            </div>
            <Link href="/journal" className="text-sm font-bold text-[#142E24] hover:text-[#E85D2A]">
              All Articles →
            </Link>
          </div>
          <div className="mt-7 grid gap-6 md:grid-cols-3">
            {cms.articles.map((a) => (
              <Link
                key={a.id}
                href={`/journal/${a.slug}`}
                className="group overflow-hidden rounded-2xl border border-[#E2DFD7] bg-white transition hover:shadow-lg"
              >
                <div className="aspect-video overflow-hidden bg-[#EFECE6]">
                  <img
                    src={a.coverImage}
                    alt={a.title}
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#E85D2A]">
                    {a.categoryTag} · {a.readMinutes} min read
                  </span>
                  <h3 className="mt-2 text-base font-extrabold text-[#111815] group-hover:text-[#142E24]">
                    {a.title}
                  </h3>
                  <p className="mt-2 line-clamp-2 text-xs text-[#646C68]">{a.excerpt}</p>
                </div>
              </Link>
            ))}
          </div>
        </MotionSection>
      ) : null}

      {/* 11. Newsletter */}
      <MotionSection className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl bg-[#142E24] p-8 text-white sm:p-12 lg:flex lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#FF9F7A]">
              Club Dispatch
            </span>
            <h2 className="mt-2 font-[var(--font-display)] text-3xl font-extrabold">
              First Access To Limited Willow &amp; Carbon Drops
            </h2>
            <p className="mt-2 text-sm text-[#C7CBC8]">
              Join 18,000+ athletes receiving training briefs, restock alerts, and seasonal member codes.
            </p>
            <NewsletterForm />
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4 text-center lg:mt-0">
            <div className="rounded-2xl border border-white/15 bg-white/5 px-6 py-4">
              <p className="font-mono text-2xl font-extrabold text-[#FF9F7A]">15+</p>
              <p className="mt-1 text-xs text-[#C7CBC8]">Sports Disciplines</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 px-6 py-4">
              <p className="font-mono text-2xl font-extrabold text-[#FF9F7A]">48h</p>
              <p className="mt-1 text-xs text-[#C7CBC8]">Metro Delivery</p>
            </div>
          </div>
        </div>
      </MotionSection>
    </MotionPage>
  );
}
