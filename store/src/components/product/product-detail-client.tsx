'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Maximize2,
  Play,
  Ruler,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { MotionPage } from '@sm-sports/ui';
import { calculateDiscountPercent, formatInr } from '@sm-sports/shared';
import { ProductCard, type ProductCardItem } from '@/components/product-card';
import { useCart } from '@/hooks/use-cart';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

export interface ProductDetailData {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string;
  description: string;
  specifications: Record<string, string>;
  sizeGuide?: Array<{
    size: string;
    chestOrLength: string;
    waistOrWidth: string;
    fitNote?: string;
  }> | null;
  warrantyInfo?: string | null;
  videoUrl?: string | null;
  mrpPaise: number;
  pricePaise: number;
  gstRateBps: number;
  hsnCode: string;
  ratingAvg: number;
  reviewCount: number;
  category: { id: string; name: string; slug: string; parent?: { name: string; slug: string } | null };
  brand: { id: string; name: string; slug: string };
  images: Array<{ id: string; url: string; altText?: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    size?: string | null;
    color?: string | null;
    colorHex?: string | null;
    weight?: string | null;
    mrpPaise: number;
    pricePaise: number;
    imageUrl?: string | null;
    availableStock: number;
  }>;
  reviews: Array<{
    id: string;
    rating: number;
    title: string;
    comment: string;
    isVerifiedPurchase: boolean;
    createdAt: string;
    user: { firstName: string; lastName: string };
  }>;
  relatedProducts: ProductCardItem[];
}

export function ProductDetailClient({ product }: { product: ProductDetailData }) {
  const router = useRouter();
  const { addItem } = useCart();
  const user = useCommerceStore((s) => s.user);
  const toggleCompare = useCommerceStore((s) => s.toggleCompare);
  const compareList = useCommerceStore((s) => s.compareList);
  const addRecentlyViewed = useCommerceStore((s) => s.addRecentlyViewed);
  const recentlyViewed = useCommerceStore((s) => s.recentlyViewed);
  const wishlistIds = useCommerceStore((s) => s.wishlistIds);
  const toggleWishlistId = useCommerceStore((s) => s.toggleWishlistId);

  const [imgIdx, setImgIdx] = useState(0);
  const [zoomPos, setZoomPos] = useState<{ x: number; y: number } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.variants.find((v) => v.availableStock > 0)?.id ?? product.variants[0]?.id ?? '',
  );
  const [qty, setQty] = useState(1);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [pincode, setPincode] = useState('');
  const [estimate, setEstimate] = useState<{
    estimatedDays: string;
    courierPartners: string[];
    codAvailable: boolean;
  } | null>(null);
  const [estimateError, setEstimateError] = useState('');
  const [adding, setAdding] = useState(false);
  const wishlisted = wishlistIds.includes(product.id);

  // Review state
  const [reviews, setReviews] = useState(product.reviews);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewStatus, setReviewStatus] = useState('');

  useEffect(() => {
    addRecentlyViewed({
      id: product.id,
      slug: product.slug,
      name: product.name,
      pricePaise: product.pricePaise,
      mrpPaise: product.mrpPaise,
      brandName: product.brand.name,
      imageUrl: product.images[0]?.url ?? null,
    });
  }, [product.id]);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const images =
    product.images.length > 0
      ? product.images
      : [{ id: 'fallback', url: '/images/product-placeholder.svg', altText: product.name }];
  const currentImg = images[imgIdx] ?? images[0]!;

  const pricePaise = activeVariant?.pricePaise ?? product.pricePaise;
  const mrpPaise = activeVariant?.mrpPaise ?? product.mrpPaise;
  const discount = calculateDiscountPercent(mrpPaise, pricePaise);
  const availableStock = activeVariant?.availableStock ?? 0;
  const isCompared = compareList.some((c) => c.id === product.id);

  async function handleAddToCart() {
    if (!activeVariant || availableStock <= 0) return;
    setAdding(true);
    try {
      await addItem({ variantId: activeVariant.id, quantity: qty });
    } finally {
      setAdding(false);
    }
  }

  function handleBuyNow() {
    if (!activeVariant || availableStock <= 0) return;
    router.push(`/checkout?buyNowVariant=${activeVariant.id}&qty=${qty}`);
  }

  async function handleCheckPincode(e: React.FormEvent) {
    e.preventDefault();
    setEstimateError('');
    try {
      const { data } = await api.get(`/shipping/estimate?pincode=${pincode.trim()}`);
      setEstimate(data);
    } catch {
      setEstimate(null);
      setEstimateError('Enter a valid 6-digit Indian PIN code.');
    }
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewStatus('');
    if (!user) {
      router.push('/account/login');
      return;
    }
    try {
      const { data } = await api.post('/reviews', {
        productId: product.id,
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
      setReviews((prev) => [
        {
          ...data,
          user: { firstName: user.firstName, lastName: user.lastName },
        },
        ...prev,
      ]);
      setReviewTitle('');
      setReviewComment('');
      setReviewStatus('Review published! Thank you for sharing.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? 'Could not submit review';
      setReviewStatus(msg);
    }
  }

  const otherRecentlyViewed = recentlyViewed.filter((r) => r.id !== product.id);

  return (
    <MotionPage className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-6 flex flex-wrap items-center gap-2 text-xs font-semibold text-[#646C68]">
        <Link href="/" className="hover:text-[#111815]">Home</Link>
        <span>/</span>
        {product.category.parent ? (
          <>
            <Link href={`/category/${product.category.parent.slug}`} className="hover:text-[#111815]">
              {product.category.parent.name}
            </Link>
            <span>/</span>
          </>
        ) : null}
        <Link href={`/category/${product.category.slug}`} className="hover:text-[#111815]">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="text-[#111815]">{product.name}</span>
      </nav>

      <div className="grid gap-10 lg:grid-cols-2">
        {/* Image Slider + Thumbnail Gallery + Lens Zoom */}
        <div className="space-y-4">
          <div
            className="relative aspect-square overflow-hidden rounded-3xl border border-[#E2DFD7] bg-[#F4F2EC]"
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || images.length <= 1) return;
              const deltaX = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(deltaX) > 40) {
                setImgIdx((prev) =>
                  deltaX < 0 ? (prev + 1) % images.length : (prev - 1 + images.length) % images.length,
                );
              }
            }}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              setZoomPos({
                x: ((e.clientX - rect.left) / rect.width) * 100,
                y: ((e.clientY - rect.top) / rect.height) * 100,
              });
            }}
            onMouseLeave={() => setZoomPos(null)}
          >
            <AnimatePresence mode="wait">
              <motion.img
                key={currentImg.url}
                src={currentImg.url}
                alt={currentImg.altText ?? product.name}
                onClick={() => setLightboxOpen(true)}
                initial={{ opacity: 0.35, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.35 }}
                transition={{ duration: 0.25 }}
                className="h-full w-full cursor-zoom-in object-cover transition-transform duration-150"
                style={
                  zoomPos
                    ? {
                        transform: 'scale(1.65)',
                        transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                      }
                    : undefined
                }
              />
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Open fullscreen image viewer"
              className="absolute right-3 top-3 z-10 rounded-full bg-white/90 p-2 text-[#111815] shadow hover:bg-[#142E24] hover:text-white cursor-pointer"
            >
              <Maximize2 className="h-4 w-4" />
            </button>

            {images.length > 1 ? (
              <>
                <motion.button
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() =>
                    setImgIdx((prev) => (prev - 1 + images.length) % images.length)
                  }
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => setImgIdx((prev) => (prev + 1) % images.length)}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2 shadow cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </motion.button>
              </>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3">
            {images.map((img, idx) => (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                key={img.id}
                type="button"
                onClick={() => setImgIdx(idx)}
                className={`h-20 w-20 overflow-hidden rounded-2xl border-2 bg-[#F4F2EC] cursor-pointer ${
                  idx === imgIdx ? 'border-[#E85D2A]' : 'border-[#E2DFD7]'
                }`}
              >
                <img src={img.url} alt="" className="h-full w-full object-cover" />
              </motion.button>
            ))}
            {product.videoUrl ? (
              <a
                href={product.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="flex h-20 w-24 flex-col items-center justify-center rounded-2xl border border-[#D4D0C7] bg-white text-[11px] font-bold text-[#142E24]"
              >
                <Play className="mb-1 h-5 w-5 text-[#E85D2A]" />
                Product Video
              </a>
            ) : null}
          </div>
        </div>

        {/* Product Info & Purchase Controls */}
        <div className="space-y-6">
          <div>
            <div className="flex items-center justify-between">
              <Link
                href={`/brands/${product.brand.slug}`}
                className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#E85D2A]"
              >
                {product.brand.name}
              </Link>
              <span className="font-mono text-xs text-[#646C68]">
                SKU: {activeVariant?.sku ?? product.skuPrefix}
              </span>
            </div>

            <h1 className="mt-2 font-[var(--font-display)] text-3xl font-extrabold leading-tight text-[#111815] sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-3 flex items-center gap-3">
              <div className="flex items-center gap-1 rounded-full bg-[#EFECE6] px-3 py-1 text-xs font-bold text-[#142E24]">
                <Star className="h-3.5 w-3.5 fill-[#E85D2A] text-[#E85D2A]" />
                {product.ratingAvg.toFixed(1)} ({reviews.length} reviews)
              </div>
              {availableStock > 5 ? (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                  In Stock ({availableStock} ready)
                </span>
              ) : availableStock > 0 ? (
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                  Low Stock — Only {availableStock} left
                </span>
              ) : (
                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                  Out of Stock
                </span>
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#454D49]">
              {product.shortDescription}
            </p>
          </div>

          {/* Pricing */}
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-mono text-3xl font-extrabold text-[#142E24]">
                {formatInr(pricePaise)}
              </span>
              {mrpPaise > pricePaise ? (
                <>
                  <span className="font-mono text-base text-[#8A918D] line-through">
                    {formatInr(mrpPaise)}
                  </span>
                  <span className="rounded-full bg-[#E85D2A]/15 px-2.5 py-0.5 font-mono text-xs font-bold text-[#E85D2A]">
                    Save {discount}%
                  </span>
                </>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-[#646C68]">
              Inclusive of {(product.gstRateBps / 100).toFixed(0)}% GST (HSN {product.hsnCode}) · GST Tax Invoice Provided
            </p>
          </div>

          {/* Variant Selector */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#111815]">
                Select Variant / Size &amp; Color
              </span>
              {product.sizeGuide && product.sizeGuide.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSizeGuideOpen(true)}
                  className="flex items-center gap-1 text-xs font-bold text-[#142E24] underline cursor-pointer"
                >
                  <Ruler className="h-3.5 w-3.5" /> Size Guide
                </button>
              ) : null}
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {product.variants.map((v) => {
                const selected = v.id === activeVariant?.id;
                const outOfStock = v.availableStock <= 0;
                return (
                  <motion.button
                    whileHover={outOfStock ? undefined : { scale: 1.02 }}
                    whileTap={outOfStock ? undefined : { scale: 0.97 }}
                    key={v.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => {
                      if (!outOfStock) {
                        setSelectedVariantId(v.id);
                        setQty(1);
                      }
                    }}
                    className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 text-left transition ${
                      outOfStock
                        ? 'cursor-not-allowed border-[#E2DFD7] bg-[#F7F6F2] text-[#8A918D] opacity-60'
                        : selected
                          ? 'cursor-pointer border-[#142E24] bg-[#142E24] text-white'
                          : 'cursor-pointer border-[#E2DFD7] bg-white text-[#111815] hover:border-[#142E24]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      {v.colorHex ? (
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border border-white/40"
                          style={{ backgroundColor: v.colorHex }}
                        />
                      ) : null}
                      <div>
                        <p className={`text-xs font-bold ${outOfStock ? 'line-through' : ''}`}>
                          {v.title}
                        </p>
                        <p
                          className={`text-[10px] ${
                            outOfStock
                              ? 'font-semibold text-red-600'
                              : selected
                                ? 'text-white/75'
                                : 'text-[#646C68]'
                          }`}
                        >
                          {outOfStock ? 'Out of stock' : `${v.availableStock} in stock`}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold">
                      {formatInr(v.pricePaise)}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Quantity + CTA Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-12 items-center rounded-full border border-[#D4D0C7] bg-white px-3">
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-2 text-base font-bold cursor-pointer"
              >
                −
              </motion.button>
              <span className="w-8 text-center font-mono text-sm font-bold">{qty}</span>
              <motion.button
                whileTap={{ scale: 0.85 }}
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                className="px-2 text-base font-bold cursor-pointer"
              >
                +
              </motion.button>
            </div>

            <motion.button
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              disabled={availableStock <= 0 || adding}
              onClick={handleAddToCart}
              className="btn-sheen flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#142E24] px-6 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#1E4335] disabled:bg-neutral-400 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              {adding ? 'Adding...' : 'Add to Bag'}
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              disabled={availableStock <= 0}
              onClick={handleBuyNow}
              className="btn-sheen flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#D95D39] px-6 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#B84727] disabled:bg-neutral-400 cursor-pointer"
            >
              <Zap className="h-4 w-4" /> Buy Now
            </motion.button>
          </div>

          <div className="flex gap-3">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={async () => {
                if (!user) {
                  router.push('/account/login');
                  return;
                }
                if (wishlisted) {
                  await api.delete(`/wishlist/${product.id}`);
                  toggleWishlistId(product.id);
                } else {
                  await api.post('/wishlist', {
                    productId: product.id,
                    variantId: activeVariant?.id,
                  });
                  toggleWishlistId(product.id);
                }
              }}
              className="inline-flex items-center gap-2 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#111815] cursor-pointer"
            >
              <Heart className={`h-3.5 w-3.5 ${wishlisted ? 'fill-[#E85D2A] text-[#E85D2A]' : ''}`} />
              {wishlisted ? 'Saved to Wishlist' : 'Save to Wishlist'}
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              type="button"
              onClick={() =>
                toggleCompare({
                  id: product.id,
                  slug: product.slug,
                  name: product.name,
                  brandName: product.brand.name,
                  categoryName: product.category.name,
                  pricePaise,
                  mrpPaise,
                  ratingAvg: product.ratingAvg,
                  imageUrl: currentImg.url,
                  specifications: product.specifications,
                  warrantyInfo: product.warrantyInfo,
                })
              }
              className="inline-flex items-center gap-2 rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#111815] cursor-pointer"
            >
              <Scale className="h-3.5 w-3.5" />
              {isCompared ? 'Added to Compare' : 'Compare'}
            </motion.button>
          </div>

          {/* Delivery Estimator & Warranty */}
          <div className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <form onSubmit={handleCheckPincode} className="flex gap-2">
              <div className="relative flex-1">
                <Truck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#142E24]" />
                <input
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  maxLength={6}
                  placeholder="Enter 6-digit PIN code for delivery date"
                  className="h-10 w-full rounded-xl border border-[#D4D0C7] pl-9 pr-3 text-xs"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#EFECE6] px-4 text-xs font-bold text-[#142E24] hover:bg-[#E2DFD7] cursor-pointer"
              >
                Check
              </button>
            </form>
            {estimateError ? (
              <p className="text-xs text-red-600">{estimateError}</p>
            ) : null}
            {estimate ? (
              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
                <p className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="h-4 w-4" /> Estimated delivery in{' '}
                  {estimate.estimatedDays}
                </p>
                <p className="mt-1 text-[11px]">
                  Partners: {estimate.courierPartners.join(', ')} · COD{' '}
                  {estimate.codAvailable ? 'Available' : 'Unavailable'}
                </p>
              </div>
            ) : null}
            {product.warrantyInfo ? (
              <p className="flex items-center gap-2 text-xs font-medium text-[#454D49]">
                <ShieldCheck className="h-4 w-4 text-[#142E24]" />
                Warranty: {product.warrantyInfo}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Description & Technical Specs */}
      <section className="mt-14 grid gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-7">
          <h2 className="font-[var(--font-display)] text-xl font-extrabold text-[#111815]">
            Engineering &amp; Performance Overview
          </h2>
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#454D49]">
            {product.description}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-7">
          <h2 className="font-[var(--font-display)] text-xl font-extrabold text-[#111815]">
            Technical Specifications
          </h2>
          <dl className="mt-4 divide-y divide-[#EFECE6]">
            {Object.entries(product.specifications ?? {}).map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5 text-sm">
                <dt className="font-semibold text-[#646C68]">{k}</dt>
                <dd className="font-bold text-[#111815]">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Customer Reviews */}
      <section className="mt-14 rounded-2xl border border-[#E2DFD7] bg-white p-7">
        <div className="grid gap-10 lg:grid-cols-[1fr_360px]">
          <div>
            <h2 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
              Athlete Reviews ({reviews.length})
            </h2>
            <div className="mt-6 space-y-5">
              {reviews.length === 0 ? (
                <p className="text-sm text-[#646C68]">No reviews yet. Be the first to review!</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="border-b border-[#EFECE6] pb-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="flex text-[#E85D2A]">
                          {Array.from({ length: rev.rating }).map((_, idx) => (
                            <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                          ))}
                        </div>
                        <span className="text-xs font-bold text-[#111815]">{rev.title}</span>
                      </div>
                      {rev.isVerifiedPurchase ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Verified Buyer
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[#454D49]">{rev.comment}</p>
                    <p className="mt-2 text-[11px] font-semibold text-[#646C68]">
                      {rev.user.firstName} {rev.user.lastName}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleSubmitReview}
            className="rounded-2xl bg-[#F7F6F2] p-5 space-y-3"
          >
            <h3 className="text-sm font-extrabold text-[#111815]">Write a Review</h3>
            <select
              value={reviewRating}
              onChange={(e) => setReviewRating(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs font-bold"
            >
              {[5, 4, 3, 2, 1].map((r) => (
                <option key={r} value={r}>
                  {r} Stars
                </option>
              ))}
            </select>
            <input
              required
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline (e.g. Incredible sweet spot)"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
            />
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share fit, durability, and match performance..."
              className="w-full rounded-xl border border-[#D4D0C7] bg-white p-3 text-xs"
            />
            <button
              type="submit"
              className="w-full rounded-full bg-[#142E24] py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Submit Review
            </button>
            {reviewStatus ? (
              <p className="text-xs font-semibold text-[#142E24]">{reviewStatus}</p>
            ) : null}
          </form>
        </div>
      </section>

      {/* Related Products */}
      {product.relatedProducts?.length > 0 ? (
        <section className="mt-14">
          <h2 className="font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
            Related Performance Gear
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {product.relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Recently Viewed */}
      {otherRecentlyViewed.length > 0 ? (
        <section className="mt-14">
          <h2 className="font-[var(--font-display)] text-xl font-extrabold text-[#111815]">
            Recently Viewed
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {otherRecentlyViewed.slice(0, 4).map((rv) => (
              <Link
                key={rv.id}
                href={`/products/${rv.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-3 hover:border-[#142E24]"
              >
                <img
                  src={rv.imageUrl || '/images/product-placeholder.svg'}
                  alt={rv.name}
                  className="h-14 w-14 rounded-xl bg-[#F4F2EC] object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#111815]">{rv.name}</p>
                  <p className="font-mono text-xs font-bold text-[#142E24]">
                    {formatInr(rv.pricePaise)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Size Guide Modal */}
      <AnimatePresence>
        {sizeGuideOpen && product.sizeGuide ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-[#111815]">Size &amp; Fit Guide</h3>
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={() => setSizeGuideOpen(false)}
                  className="rounded-full p-1 hover:bg-[#EFECE6] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </motion.button>
              </div>
              <table className="mt-4 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2DFD7] text-[#646C68]">
                    <th className="py-2">Size</th>
                    <th className="py-2">Length / Chest</th>
                    <th className="py-2">Width / Waist</th>
                    <th className="py-2">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {product.sizeGuide.map((row) => (
                    <tr key={row.size}>
                      <td className="py-2.5 font-bold">{row.size}</td>
                      <td className="py-2.5">{row.chestOrLength}</td>
                      <td className="py-2.5">{row.waistOrWidth}</td>
                      <td className="py-2.5 text-[#646C68]">{row.fitNote ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Fullscreen Image Viewer (Lightbox + Swipe) */}
      <AnimatePresence>
        {lightboxOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxOpen(false)}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || images.length <= 1) return;
              const deltaX = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(deltaX) > 40) {
                setImgIdx((prev) =>
                  deltaX < 0 ? (prev + 1) % images.length : (prev - 1 + images.length) % images.length,
                );
              }
            }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close fullscreen viewer"
              className="absolute right-5 top-5 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div
              className="relative flex max-h-[80vh] w-full max-w-4xl items-center justify-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={currentImg.url}
                alt={currentImg.altText ?? product.name}
                className="max-h-[78vh] w-auto rounded-2xl object-contain"
              />
              {images.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setImgIdx((prev) => (prev - 1 + images.length) % images.length)}
                    aria-label="Previous fullscreen image"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-[#111815] shadow cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setImgIdx((prev) => (prev + 1) % images.length)}
                    aria-label="Next fullscreen image"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-2.5 text-[#111815] shadow cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              ) : null}
            </div>

            {images.length > 1 ? (
              <div
                className="mt-4 flex gap-2 overflow-x-auto"
                onClick={(e) => e.stopPropagation()}
              >
                {images.map((img, idx) => (
                  <button
                    key={img.id + '-lb'}
                    type="button"
                    onClick={() => setImgIdx(idx)}
                    className={`h-14 w-14 overflow-hidden rounded-xl border-2 cursor-pointer ${
                      idx === imgIdx ? 'border-[#D95D39]' : 'border-white/30 opacity-70'
                    }`}
                  >
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </MotionPage>
  );
}
