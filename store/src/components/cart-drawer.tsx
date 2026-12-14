'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { formatInr } from '@sm-sports/shared';
import { useCart } from '@/hooks/use-cart';
import { useCommerceStore } from '@/store/commerce.store';

export function CartDrawer() {
  const isCartOpen = useCommerceStore((s) => s.isCartOpen);
  const setCartOpen = useCommerceStore((s) => s.setCartOpen);
  const {
    cart,
    updateItem,
    removeItem,
    applyCoupon,
    removeCoupon,
    couponError,
    cartError,
  } = useCart();
  const [couponInput, setCouponInput] = useState('');

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!couponInput.trim()) return;
    try {
      await applyCoupon(couponInput.trim());
      setCouponInput('');
    } catch {
      // Inline couponError is exposed from useCart
    }
  }

  return (
    <AnimatePresence>
      {isCartOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="flex h-full w-full max-w-md flex-col bg-[#F7F6F2] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2DFD7] bg-white px-6 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#142E24]" />
                <h2 className="text-base font-extrabold text-[#111815]">
                  Your Gear Bag ({cart?.itemCount ?? 0})
                </h2>
              </div>
              <motion.button
                type="button"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={() => setCartOpen(false)}
                className="rounded-full p-1.5 text-[#646C68] hover:bg-[#EFECE6] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </motion.button>
            </div>

            <div className="bg-[#142E24] px-6 py-2.5 text-xs font-medium text-white">
              {(cart?.freeShippingRemainingPaise ?? 0) > 0 ? (
                <span>
                  Add{' '}
                  <strong className="font-mono text-[#FF9F7A]">
                    {formatInr(cart?.freeShippingRemainingPaise ?? 0)}
                  </strong>{' '}
                  more for free express shipping across India
                </span>
              ) : (
                <span>You unlocked FREE Express Shipping across India!</span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {!cart || cart.items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <ShoppingBag className="h-12 w-12 text-[#A7ADA9]" />
                  <p className="mt-4 text-base font-bold text-[#111815]">Your bag is empty</p>
                  <p className="mt-1 text-xs text-[#646C68]">
                    Explore SG cricket bats, Nivia match balls, and Yonex rackets.
                  </p>
                  <Link
                    href="/shop"
                    onClick={() => setCartOpen(false)}
                    className="mt-5 rounded-full bg-[#E85D2A] px-6 py-2.5 text-xs font-bold text-white"
                  >
                    Browse Equipment
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.items.map((item) => (
                    <motion.div
                      layout
                      key={item.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex gap-3.5 rounded-2xl border border-[#E2DFD7] bg-white p-3.5"
                    >
                      <img
                        src={item.variant.imageUrl || '/images/product-placeholder.svg'}
                        alt={item.product.name}
                        className="h-20 w-20 rounded-xl bg-[#F4F2EC] object-cover"
                      />
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <Link
                              href={`/products/${item.product.slug}`}
                              onClick={() => setCartOpen(false)}
                              className="text-xs font-bold text-[#111815] hover:underline"
                            >
                              {item.product.name}
                            </Link>
                            <p className="text-[11px] text-[#646C68]">{item.variant.title}</p>
                          </div>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.85 }}
                            onClick={() => void removeItem(item.id).catch(() => undefined)}
                            className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </motion.button>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <div className="flex items-center gap-2 rounded-full border border-[#D4D0C7] px-2 py-1">
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.8 }}
                              onClick={() =>
                                void updateItem({
                                  itemId: item.id,
                                  quantity: item.quantity - 1,
                                }).catch(() => undefined)
                              }
                              className="p-0.5 text-[#111815] cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </motion.button>
                            <span className="font-mono text-xs font-bold">{item.quantity}</span>
                            <motion.button
                              type="button"
                              whileTap={{ scale: 0.8 }}
                              onClick={() =>
                                void updateItem({
                                  itemId: item.id,
                                  quantity: item.quantity + 1,
                                }).catch(() => undefined)
                              }
                              className="p-0.5 text-[#111815] cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </motion.button>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#142E24]">
                            {formatInr(item.lineTotalPaise)}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>

            {cart && cart.items.length > 0 ? (
              <div className="border-t border-[#E2DFD7] bg-white p-6">
                {cart.coupon ? (
                  <div className="mb-3 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <Tag className="h-3.5 w-3.5" /> Applied {cart.coupon.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void removeCoupon().catch(() => undefined)}
                      className="font-bold underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleApplyCoupon} className="mb-3 flex gap-2">
                    <input
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value)}
                      placeholder="Enter promo code"
                      className="h-9 flex-1 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase"
                    />
                    <motion.button
                      type="submit"
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.95 }}
                      className="rounded-xl bg-[#142E24] px-4 text-xs font-bold text-white cursor-pointer"
                    >
                      Apply
                    </motion.button>
                  </form>
                )}
                {couponError || cartError ? (
                  <p className="mb-2 text-xs text-red-600">{couponError ?? cartError}</p>
                ) : null}

                <div className="space-y-1.5 text-xs text-[#646C68]">
                  <div className="flex justify-between">
                    <span>Subtotal (incl. GST)</span>
                    <span className="font-mono font-semibold text-[#111815]">
                      {formatInr(cart.subtotalPaise)}
                    </span>
                  </div>
                  {cart.discountPaise > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span>Coupon Discount</span>
                      <span className="font-mono font-semibold">
                        -{formatInr(cart.discountPaise)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between">
                    <span>Shipping</span>
                    <span className="font-mono font-semibold text-[#111815]">
                      {cart.shippingPaise === 0 ? 'FREE' : formatInr(cart.shippingPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#EFECE6] pt-2 text-sm font-extrabold text-[#111815]">
                    <span>Total</span>
                    <span className="font-mono text-[#142E24]">{formatInr(cart.totalPaise)}</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <Link
                    href="/cart"
                    onClick={() => setCartOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full border border-[#D4D0C7] text-xs font-bold text-[#111815] hover:border-[#142E24]"
                  >
                    View Cart
                  </Link>
                  <Link
                    href="/checkout"
                    onClick={() => setCartOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full bg-[#E85D2A] text-xs font-bold text-white hover:bg-[#C94A1C]"
                  >
                    Checkout Now
                  </Link>
                </div>
              </div>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
