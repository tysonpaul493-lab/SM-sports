'use client';

import Link from 'next/link';
import { motion } from 'motion/react';
import { Heart, Scale, ShoppingBag, Star } from 'lucide-react';
import { calculateDiscountPercent, formatInr } from '@sm-sports/shared';
import { useCart } from '@/hooks/use-cart';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';
import { useState } from 'react';

export interface ProductCardItem {
  id: string;
  name: string;
  slug: string;
  mrpPaise: number;
  pricePaise: number;
  ratingAvg: number;
  reviewCount: number;
  isNewArrival?: boolean;
  isBestSeller?: boolean;
  availableStock?: number;
  warrantyInfo?: string | null;
  specifications?: Record<string, string>;
  brand: { name: string; slug: string };
  category: { name: string; slug: string };
  images: Array<{ url: string; altText?: string | null }>;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    color?: string | null;
    colorHex?: string | null;
    pricePaise: number;
    mrpPaise: number;
    inventory?: { quantityOnHand: number; quantityReserved: number } | null;
  }>;
}

export function ProductCard({ product }: { product: ProductCardItem }) {
  const { addItem } = useCart();
  const user = useCommerceStore((s) => s.user);
  const compareList = useCommerceStore((s) => s.compareList);
  const toggleCompare = useCommerceStore((s) => s.toggleCompare);
  const [adding, setAdding] = useState(false);
  const [wishlisted, setWishlisted] = useState(false);

  const primaryImage = product.images[0]?.url ?? '/images/campus-cr-guide-1.webp';
  const defaultVariant =
    product.variants.find(
      (v) => (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0) > 0,
    ) ?? product.variants[0];
  const availStock =
    product.availableStock ??
    product.variants.reduce(
      (sum, v) =>
        sum +
        Math.max(
          0,
          (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
        ),
      0,
    );
  const discount = calculateDiscountPercent(product.mrpPaise, product.pricePaise);
  const isCompared = compareList.some((c) => c.id === product.id);

  const colorSwatches = Array.from(
    new Map(
      product.variants
        .filter((v) => v.colorHex)
        .map((v) => [v.colorHex!, { hex: v.colorHex!, name: v.color ?? '' }]),
    ).values(),
  ).slice(0, 4);

  async function handleQuickAdd(e: React.MouseEvent) {
    e.preventDefault();
    if (!defaultVariant || availStock <= 0 || adding) return;
    setAdding(true);
    try {
      await addItem({ variantId: defaultVariant.id, quantity: 1 });
    } finally {
      setAdding(false);
    }
  }

  async function handleWishlist(e: React.MouseEvent) {
    e.preventDefault();
    if (!user) {
      window.location.href = '/account/login';
      return;
    }
    if (wishlisted) {
      await api.delete(`/wishlist/${product.id}`);
      setWishlisted(false);
    } else {
      await api.post('/wishlist', { productId: product.id, variantId: defaultVariant?.id });
      setWishlisted(true);
    }
  }

  return (
    <motion.div
      whileHover={{ y: -5 }}
      transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      className="group flex flex-col rounded-2xl border border-[#E2DFD7] bg-white p-3 transition-shadow duration-300 hover:border-[#142E24]/30 hover:shadow-[0_14px_34px_rgba(20,46,36,0.10)]"
    >
      <div className="relative aspect-square overflow-hidden rounded-xl bg-[#F4F2EC]">
        <Link href={`/products/${product.slug}`} className="block h-full w-full">
          <img
            src={primaryImage}
            alt={product.name}
            className="h-full w-full object-cover transition-all duration-500 group-hover:scale-108"
          />
          {product.images[1]?.url ? (
            <img
              src={product.images[1].url}
              alt={`${product.name} alternate view`}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-0 transition-all duration-500 group-hover:scale-105 group-hover:opacity-100"
            />
          ) : null}
        </Link>

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {discount > 0 ? (
            <span className="rounded-full bg-[#D95D39] px-2.5 py-1 text-[10px] font-bold tracking-wider text-white shadow-sm uppercase">
              -{discount}%
            </span>
          ) : null}
          {product.isBestSeller ? (
            <span className="rounded-full bg-[#142E24] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#F7F6F2] uppercase">
              Best Seller
            </span>
          ) : product.isNewArrival ? (
            <span className="rounded-full bg-[#EFECE6] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#142E24] uppercase">
              New
            </span>
          ) : null}
        </div>

        <div className="absolute right-3 top-3 flex flex-col gap-1.5">
          <motion.button
            type="button"
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.85 }}
            onClick={handleWishlist}
            aria-label="Add to wishlist"
            className={`flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm transition-colors cursor-pointer ${
              wishlisted ? 'text-[#E85D2A]' : 'text-[#111815] hover:text-[#E85D2A]'
            }`}
          >
            <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
          </motion.button>
          <motion.button
            type="button"
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.85 }}
            onClick={(e) => {
              e.preventDefault();
              toggleCompare({
                id: product.id,
                slug: product.slug,
                name: product.name,
                brandName: product.brand.name,
                categoryName: product.category.name,
                pricePaise: product.pricePaise,
                mrpPaise: product.mrpPaise,
                ratingAvg: product.ratingAvg,
                imageUrl: primaryImage,
                specifications: product.specifications ?? {},
                warrantyInfo: product.warrantyInfo,
              });
            }}
            aria-label="Compare product"
            className={`flex h-8 w-8 items-center justify-center rounded-full shadow-sm transition-colors cursor-pointer ${
              isCompared
                ? 'bg-[#142E24] text-white'
                : 'bg-white/95 text-[#111815] hover:bg-[#142E24] hover:text-white'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
          </motion.button>
        </div>

        <div className="absolute inset-x-3 bottom-3 translate-y-2 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.94 }}
            disabled={availStock <= 0 || adding}
            onClick={handleQuickAdd}
            className="btn-sheen flex w-full items-center justify-center gap-2 rounded-full bg-[#142E24] py-2.5 text-xs font-bold text-white shadow-lg transition-colors hover:bg-[#D95D39] disabled:bg-neutral-400 cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {availStock <= 0 ? 'Out of Stock' : adding ? 'Adding...' : 'Quick Add to Bag'}
          </motion.button>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-2.5 pt-3.5">
        <div>
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#646C68]">
            <span>{product.brand.name}</span>
            <span className="flex items-center gap-1 text-[#111815]">
              <Star className="h-3 w-3 fill-[#E85D2A] text-[#E85D2A]" />
              {product.ratingAvg.toFixed(1)}
            </span>
          </div>
          <Link
            href={`/products/${product.slug}`}
            className="mt-1 line-clamp-2 text-sm font-bold leading-snug text-[#111815] hover:text-[#142E24]"
          >
            {product.name}
          </Link>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-base font-bold text-[#142E24]">
              {formatInr(product.pricePaise)}
            </span>
            {product.mrpPaise > product.pricePaise ? (
              <span className="font-mono text-xs text-[#8A918D] line-through">
                {formatInr(product.mrpPaise)}
              </span>
            ) : null}
          </div>
          {colorSwatches.length > 0 ? (
            <div className="flex items-center gap-1">
              {colorSwatches.map((s) => (
                <span
                  key={s.hex}
                  title={s.name}
                  className="h-3.5 w-3.5 rounded-full border border-[#D4D0C7]"
                  style={{ backgroundColor: s.hex }}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}
