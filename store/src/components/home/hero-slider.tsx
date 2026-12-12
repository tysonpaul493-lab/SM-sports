'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ChevronLeft, ChevronRight, Flame, ShieldCheck, Sparkles, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface HeroBannerItem {
  id: string;
  title: string;
  subtitle?: string | null;
  badgeText?: string | null;
  ctaText?: string | null;
  ctaLink?: string | null;
  imageUrl: string;
}

export function HeroSlider({ banners }: { banners: HeroBannerItem[] }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % banners.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (banners.length === 0) return null;
  const active = banners[index]!;

  return (
    <section className="relative mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
      <div className="relative min-h-[480px] overflow-hidden rounded-3xl bg-[#0D1E17] text-white shadow-[0_24px_60px_-15px_rgba(17,24,21,0.45)] sm:min-h-[560px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={active.id}
            initial={{ opacity: 0.25, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0.2 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            <motion.img
              src={active.imageUrl}
              alt={active.title}
              animate={{ scale: [1, 1.09, 1.02], x: [0, -14, 0] }}
              transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#091510]/95 via-[#0F241B]/78 to-[#0F241B]/20" />
            <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#D95D39]/12 blur-3xl" />
          </motion.div>
        </AnimatePresence>

        {/* Subtle Floating Editorial Badge */}
        <motion.div
          key={`float-${active.id}`}
          initial={{ opacity: 0, x: 20, y: 10 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          transition={{ duration: 0.55, delay: 0.15 }}
          className="animate-float-slow pointer-events-none absolute right-10 top-10 z-10 hidden rounded-2xl border border-white/15 bg-[#111815]/65 px-4 py-3 backdrop-blur-md lg:block"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E6D5B8]">
            <Sparkles className="h-3.5 w-3.5 text-[#D95D39]" /> Indian Sports Collection
          </p>
          <p className="mt-1 text-xs font-medium text-white/85">
            SG · SS Ton · Nivia · Campus · Boldfit
          </p>
        </motion.div>

        <div className="relative z-10 flex min-h-[440px] flex-col justify-between p-5 sm:min-h-[540px] sm:p-10 lg:max-w-2xl lg:p-14">
          <AnimatePresence mode="wait">
            <motion.div
              key={`copy-${active.id}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              {active.badgeText ? (
                <motion.span
                  initial={{ scale: 0.92, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1, type: 'spring', stiffness: 360 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#E6D5B8] backdrop-blur-sm"
                >
                  <Flame className="h-3.5 w-3.5 text-[#D95D39]" />
                  {active.badgeText}
                </motion.span>
              ) : null}

              <h1 className="mt-5 font-[var(--font-display)] text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:mt-6 sm:text-5xl lg:text-6xl">
                {active.title}
              </h1>

              {active.subtitle ? (
                <p className="mt-4 max-w-xl text-base leading-relaxed text-[#E2E6E3] sm:text-lg">
                  {active.subtitle}
                </p>
              ) : null}

              <div className="mt-6 flex flex-wrap items-center gap-3 sm:mt-8 sm:gap-3.5">
                <motion.div
                  whileHover={{ scale: 1.04, y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 22 }}
                >
                  <Link
                    href={active.ctaLink ?? '/shop'}
                    className="btn-sheen group inline-flex items-center gap-2 rounded-full bg-[#F7F6F2] px-5 py-3 text-xs font-extrabold text-[#142E24] shadow-lg transition-colors hover:bg-white sm:px-7 sm:py-3.5 sm:text-sm"
                  >
                    {active.ctaText ?? 'Shop Collection'}
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </Link>
                </motion.div>
                <motion.div
                  whileHover={{ scale: 1.04, y: -2 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 22 }}
                >
                  <Link
                    href="/shop?bestSeller=true"
                    className="btn-sheen inline-flex items-center gap-2 rounded-full bg-[#D95D39] px-5 py-3 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[#B84727] sm:px-6 sm:py-3.5 sm:text-sm"
                  >
                    Best Sellers
                  </Link>
                </motion.div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6">
            <div className="flex flex-wrap gap-6 text-xs text-[#E2E6E3]">
              <span className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#E6D5B8]" /> Pan-India Express Dispatch
              </span>
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#E6D5B8]" /> Genuine Brand Warranty
              </span>
            </div>

            {banners.length > 1 ? (
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() =>
                    setIndex((prev) => (prev - 1 + banners.length) % banners.length)
                  }
                  aria-label="Previous slide"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white hover:bg-[#F7F6F2] hover:text-[#142E24] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </motion.button>
                <div className="flex gap-1.5 px-1">
                  {banners.map((b, idx) => (
                    <motion.button
                      key={b.id}
                      type="button"
                      whileTap={{ scale: 0.85 }}
                      onClick={() => setIndex(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        idx === index
                          ? 'w-7 bg-[#D95D39]'
                          : 'w-2 bg-white/40 hover:bg-white/70'
                      }`}
                    />
                  ))}
                </div>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setIndex((prev) => (prev + 1) % banners.length)}
                  aria-label="Next slide"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25 bg-black/30 text-white hover:bg-[#F7F6F2] hover:text-[#142E24] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </motion.button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Continuous animated slide progress bar */}
        {banners.length > 1 ? (
          <motion.div
            key={`bar-${active.id}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 6.5, ease: 'linear' }}
            style={{ originX: 0 }}
            className="absolute bottom-0 left-0 right-0 z-20 h-1 bg-[#D95D39]"
          />
        ) : null}
      </div>
    </section>
  );
}
