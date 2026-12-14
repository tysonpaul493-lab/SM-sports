'use client';

import Link from 'next/link';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { MotionPage } from '@sm-sports/ui';
import { formatInr } from '@sm-sports/shared';
import { useCart } from '@/hooks/use-cart';

export default function CartPage() {
  const {
    cart,
    updateItem,
    removeItem,
    applyCoupon,
    removeCoupon,
    couponError,
    cartError,
  } = useCart();
  const [code, setCode] = useState('');

  return (
    <MotionPage className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
        Shopping Bag
      </h1>

      {!cart || cart.items.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-[#E2DFD7] bg-white p-12 text-center">
          <p className="text-base font-bold">Your shopping bag is empty</p>
          <Link
            href="/shop"
            className="mt-5 inline-block rounded-full bg-[#E85D2A] px-7 py-3 text-xs font-bold text-white"
          >
            Explore Gear
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            {cart.items.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-4"
              >
                <img
                  src={item.variant.imageUrl || '/images/product-placeholder.svg'}
                  alt={item.product.name}
                  className="h-24 w-24 rounded-xl bg-[#F4F2EC] object-cover"
                />
                <div className="min-w-48 flex-1">
                  <Link
                    href={`/products/${item.product.slug}`}
                    className="text-sm font-extrabold text-[#111815]"
                  >
                    {item.product.name}
                  </Link>
                  <p className="text-xs text-[#646C68]">
                    {item.variant.title} · SKU: {item.variant.sku}
                  </p>
                  <p className="mt-1 font-mono text-xs font-bold text-[#142E24]">
                    {formatInr(item.variant.pricePaise)} each
                  </p>
                </div>

                <div className="flex items-center gap-2 rounded-full border border-[#D4D0C7] px-3 py-1">
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    type="button"
                    onClick={() =>
                      void updateItem({ itemId: item.id, quantity: item.quantity - 1 }).catch(
                        () => undefined,
                      )
                    }
                    className="cursor-pointer"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </motion.button>
                  <span className="w-6 text-center font-mono text-xs font-bold">
                    {item.quantity}
                  </span>
                  <motion.button
                    whileTap={{ scale: 0.85 }}
                    type="button"
                    onClick={() =>
                      void updateItem({ itemId: item.id, quantity: item.quantity + 1 }).catch(
                        () => undefined,
                      )
                    }
                    className="cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </motion.button>
                </div>

                <span className="w-24 text-right font-mono text-sm font-extrabold text-[#142E24]">
                  {formatInr(item.lineTotalPaise)}
                </span>

                <motion.button
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.88 }}
                  type="button"
                  onClick={() => void removeItem(item.id).catch(() => undefined)}
                  className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </motion.button>
              </div>
            ))}
          </div>

          <div className="h-fit rounded-2xl border border-[#E2DFD7] bg-white p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#111815]">Order Summary</h2>
            {cart.coupon ? (
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                <span>Applied: {cart.coupon.code}</span>
                <button
                  type="button"
                  onClick={() => void removeCoupon().catch(() => undefined)}
                  className="font-bold underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!code.trim()) return;
                  try {
                    await applyCoupon(code.trim());
                    setCode('');
                  } catch {
                    // Inline couponError is exposed from useCart
                  }
                }}
                className="flex gap-2"
              >
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Enter promo code"
                  className="h-10 flex-1 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase"
                />
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  type="submit"
                  className="rounded-xl bg-[#142E24] px-4 text-xs font-bold text-white cursor-pointer"
                >
                  Apply
                </motion.button>
              </form>
            )}
            {couponError || cartError ? (
              <p className="text-xs text-red-600">{couponError ?? cartError}</p>
            ) : null}

            <div className="space-y-2 border-t border-[#EFECE6] pt-4 text-xs text-[#646C68]">
              <div className="flex justify-between">
                <span>Subtotal (incl. GST)</span>
                <span className="font-mono font-bold text-[#111815]">
                  {formatInr(cart.subtotalPaise)}
                </span>
              </div>
              {cart.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono font-bold">-{formatInr(cart.discountPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-mono font-bold text-[#111815]">
                  {cart.shippingPaise === 0 ? 'FREE' : formatInr(cart.shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Included GST</span>
                <span className="font-mono">{formatInr(cart.taxPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-[#EFECE6] pt-3 text-base font-extrabold text-[#111815]">
                <span>Total Payable</span>
                <span className="font-mono text-[#142E24]">{formatInr(cart.totalPaise)}</span>
              </div>
            </div>

            <Link
              href="/checkout"
              className="flex h-12 w-full items-center justify-center rounded-full bg-[#E85D2A] text-sm font-bold text-white hover:bg-[#C94A1C]"
            >
              Proceed to Checkout
            </Link>
          </div>
        </div>
      )}
    </MotionPage>
  );
}
