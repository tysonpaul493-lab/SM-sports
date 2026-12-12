'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { formatInr, inrToPaise } from '@sm-sports/shared';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

interface CouponRow {
  id: string;
  code: string;
  title: string;
  type: 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING';
  value: number;
  minOrderPaise: number;
  usedCount: number;
  isActive: boolean;
}

export default function AdminCouponsPage() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING'>('PERCENTAGE');
  const [value, setValue] = useState('10');
  const [minInr, setMinInr] = useState('1999');

  const { data: coupons } = useQuery<CouponRow[]>({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await adminApi.get('/admin/coupons')).data,
  });

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    const now = new Date();
    const nextYear = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
    await adminApi.post('/admin/coupons', {
      code,
      title,
      type,
      value: type === 'FIXED_PAISE' ? inrToPaise(Number(value)) : Number(value),
      minOrderPaise: inrToPaise(Number(minInr)),
      startsAt: now.toISOString(),
      expiresAt: nextYear.toISOString(),
    });
    setCode('');
    setTitle('');
    await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
  }

  return (
    <AdminShell title="Coupons & Promotions" subtitle="Create and manage seasonal discount codes">
      <form onSubmit={createCoupon} className="mb-6 grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-5">
        <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE (e.g. RUN20)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase" />
        <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Campaign Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold">
          <option value="PERCENTAGE">Percentage (%)</option>
          <option value="FIXED_PAISE">Fixed Off (₹)</option>
          <option value="FREE_SHIPPING">Free Shipping</option>
        </select>
        <input required type="number" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Value" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        <button type="submit" className="h-10 rounded-full bg-[#E85D2A] text-xs font-bold text-white cursor-pointer">
          Create Coupon
        </button>
        <input type="number" value={minInr} onChange={(e) => setMinInr(e.target.value)} placeholder="Min Order (₹)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
      </form>

      <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
        {(coupons ?? []).map((c) => (
          <div key={c.id} className="flex items-center justify-between p-4">
            <div>
              <span className="rounded-lg bg-[#142E24] px-2.5 py-1 font-mono font-bold text-white">{c.code}</span>
              <span className="ml-3 font-bold text-[#111815]">{c.title}</span>
              <p className="mt-1 text-[#646C68]">
                {c.type === 'PERCENTAGE' ? `${c.value}% Off` : c.type === 'FIXED_PAISE' ? `${formatInr(c.value)} Off` : 'Free Shipping'} · Min {formatInr(c.minOrderPaise)} · Used {c.usedCount}x
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await adminApi.delete(`/admin/coupons/${c.id}`);
                await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
              }}
              className="text-[#8A918D] hover:text-red-600 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
