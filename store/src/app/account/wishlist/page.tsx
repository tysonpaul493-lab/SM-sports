'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { MotionItem, MotionStagger } from '@sm-sports/ui';
import { formatInr } from '@sm-sports/shared';
import { AccountShell } from '@/components/account-shell';
import { useCart } from '@/hooks/use-cart';
import { api, extractStoreErrorMessage } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

interface WishlistEntry {
  id: string;
  productId: string;
  variantId?: string | null;
  product: {
    id: string;
    name: string;
    slug: string;
    pricePaise: number;
    images: Array<{ url: string }>;
    variants: Array<{ id: string }>;
  };
}

export default function WishlistPage() {
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const { addItem } = useCart();
  const setWishlistIds = useCommerceStore((s) => s.setWishlistIds);

  function load() {
    api
      .get<WishlistEntry[]>('/wishlist')
      .then((res) => {
        setItems(res.data);
        setWishlistIds(res.data.map((i) => i.productId));
      })
      .catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <AccountShell title="Saved Wishlist">
      {errorMsg ? <p className="mb-3 text-xs text-red-600">{errorMsg}</p> : null}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#646C68]">
          Your wishlist is empty.
        </div>
      ) : (
        <MotionStagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((w) => (
            <MotionItem key={w.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-4">
              <img
                src={w.product.images[0]?.url || '/images/product-placeholder.svg'}
                alt={w.product.name}
                className="aspect-square w-full rounded-xl bg-[#F4F2EC] object-cover"
              />
              <Link
                href={`/products/${w.product.slug}`}
                className="mt-3 block text-sm font-bold text-[#111815]"
              >
                {w.product.name}
              </Link>
              <p className="mt-1 font-mono text-sm font-extrabold text-[#142E24]">
                {formatInr(w.product.pricePaise)}
              </p>
              <div className="mt-3 flex gap-2">
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={async () => {
                    setErrorMsg('');
                    const vid = w.variantId ?? w.product.variants[0]?.id;
                    if (!vid) return;
                    try {
                      await addItem({ variantId: vid, quantity: 1 });
                    } catch (err: unknown) {
                      setErrorMsg(extractStoreErrorMessage(err, 'Could not move item to bag.'));
                    }
                  }}
                  className="flex-1 rounded-full bg-[#142E24] py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Move to Bag
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  type="button"
                  onClick={async () => {
                    setErrorMsg('');
                    try {
                      await api.delete(`/wishlist/${w.productId}`);
                      load();
                    } catch (err: unknown) {
                      setErrorMsg(extractStoreErrorMessage(err, 'Could not remove wishlist item.'));
                    }
                  }}
                  className="rounded-full border border-[#D4D0C7] p-2 text-[#646C68] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </motion.button>
              </div>
            </MotionItem>
          ))}
        </MotionStagger>
      )}
    </AccountShell>
  );
}
