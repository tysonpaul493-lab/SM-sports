'use client';

import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { MotionPage } from '@sm-sports/ui';
import { formatInr } from '@sm-sports/shared';
import { useCommerceStore } from '@/store/commerce.store';

export default function ComparePage() {
  const compareList = useCommerceStore((s) => s.compareList);
  const removeCompare = useCommerceStore((s) => s.removeCompare);
  const clearCompare = useCommerceStore((s) => s.clearCompare);

  const allSpecKeys = Array.from(
    new Set(compareList.flatMap((item) => Object.keys(item.specifications ?? {}))),
  );

  return (
    <MotionPage className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
            Side-by-Side Specs
          </p>
          <h1 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
            Compare Sports Gear ({compareList.length}/4)
          </h1>
        </div>
        {compareList.length > 0 ? (
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={clearCompare}
            className="rounded-full border border-[#D4D0C7] bg-white px-4 py-2 text-xs font-bold text-[#111815] cursor-pointer"
          >
            Clear All
          </motion.button>
        ) : null}
      </div>

      {compareList.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-[#E2DFD7] bg-white p-12 text-center">
          <p className="text-base font-bold text-[#111815]">
            No products selected for comparison yet
          </p>
          <p className="mt-1 text-xs text-[#646C68]">
            Click the scale icon on any product card to compare technical specs side-by-side.
          </p>
          <Link
            href="/shop"
            className="mt-5 inline-block rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-3xl border border-[#E2DFD7] bg-white">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7]">
                <th className="w-44 p-5 text-xs font-extrabold uppercase tracking-wider text-[#646C68]">
                  Attribute
                </th>
                {compareList.map((item) => (
                  <th key={item.id} className="p-5 align-top">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => removeCompare(item.id)}
                        className="absolute right-0 top-0 rounded-full p-1 text-[#646C68] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      <img
                        src={item.imageUrl || '/images/product-placeholder.svg'}
                        alt={item.name}
                        className="h-28 w-28 rounded-2xl bg-[#F4F2EC] object-cover"
                      />
                      <Link
                        href={`/products/${item.slug}`}
                        className="mt-3 block text-sm font-extrabold text-[#111815] hover:text-[#E85D2A]"
                      >
                        {item.name}
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] text-xs">
              <tr>
                <td className="p-4 font-bold text-[#646C68]">Brand</td>
                {compareList.map((i) => (
                  <td key={i.id} className="p-4 font-bold">{i.brandName}</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-bold text-[#646C68]">Price</td>
                {compareList.map((i) => (
                  <td key={i.id} className="p-4 font-mono text-sm font-extrabold text-[#142E24]">
                    {formatInr(i.pricePaise)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-bold text-[#646C68]">Rating</td>
                {compareList.map((i) => (
                  <td key={i.id} className="p-4 font-bold">{i.ratingAvg.toFixed(1)} ★</td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-bold text-[#646C68]">Warranty</td>
                {compareList.map((i) => (
                  <td key={i.id} className="p-4">{i.warrantyInfo ?? 'Standard'}</td>
                ))}
              </tr>
              {allSpecKeys.map((key) => (
                <tr key={key}>
                  <td className="p-4 font-bold text-[#646C68]">{key}</td>
                  {compareList.map((i) => (
                    <td key={i.id} className="p-4">
                      {i.specifications?.[key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </MotionPage>
  );
}
