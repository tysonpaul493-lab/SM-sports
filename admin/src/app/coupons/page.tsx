'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { formatInr, inrToPaise, paiseToInr } from '@sm-sports/shared';
import { useAdminFeedback } from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

interface CouponRow {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  type: 'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING';
  value: number;
  maxDiscountPaise?: number | null;
  minOrderPaise: number;
  usageLimit?: number | null;
  perUserLimit: number;
  applicableCategoryIds?: string[];
  startsAt: string;
  expiresAt: string;
  usedCount: number;
  isActive: boolean;
}

export default function AdminCouponsPage() {
  const qc = useQueryClient();
  const { showToast } = useAdminFeedback();

  const today = new Date().toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'PERCENTAGE' | 'FIXED_PAISE' | 'FREE_SHIPPING'>('PERCENTAGE');
  const [value, setValue] = useState('10');
  const [maxDiscountInr, setMaxDiscountInr] = useState('');
  const [minInr, setMinInr] = useState('1999');
  const [usageLimit, setUsageLimit] = useState('');
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [startsAt, setStartsAt] = useState(today);
  const [expiresAt, setExpiresAt] = useState(nextYear);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);

  const { data: coupons } = useQuery<CouponRow[]>({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await adminApi.get('/admin/coupons')).data,
  });

  const { data: categories } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await adminApi.get('/admin/categories')).data,
  });

  function resetForm() {
    setEditingId(null);
    setCode('');
    setTitle('');
    setDescription('');
    setType('PERCENTAGE');
    setValue('10');
    setMaxDiscountInr('');
    setMinInr('1999');
    setUsageLimit('');
    setPerUserLimit('1');
    setStartsAt(today);
    setExpiresAt(nextYear);
    setSelectedCategoryIds([]);
    setIsActive(true);
  }

  async function saveCoupon(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        description: description.trim() || undefined,
        type,
        value:
          type === 'FREE_SHIPPING'
            ? 0
            : type === 'FIXED_PAISE'
              ? inrToPaise(Number(value))
              : Number(value),
        maxDiscountPaise: maxDiscountInr.trim() ? inrToPaise(Number(maxDiscountInr)) : null,
        minOrderPaise: inrToPaise(Number(minInr || 0)),
        usageLimit: usageLimit.trim() ? Number(usageLimit) : null,
        perUserLimit: Number(perUserLimit || 1),
        applicableCategoryIds: selectedCategoryIds,
        startsAt: new Date(`${startsAt}T00:00:00.000Z`).toISOString(),
        expiresAt: new Date(`${expiresAt}T23:59:59.000Z`).toISOString(),
        isActive,
      };
      if (editingId) {
        await adminApi.patch(`/admin/coupons/${editingId}`, payload);
        showToast('Coupon updated');
      } else {
        await adminApi.post('/admin/coupons', payload);
        showToast('Coupon created');
      }
      resetForm();
      await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to save coupon (check code uniqueness & dates)'), 'error');
    }
  }

  function startEdit(c: CouponRow) {
    setEditingId(c.id);
    setCode(c.code);
    setTitle(c.title);
    setDescription(c.description ?? '');
    setType(c.type);
    setValue(c.type === 'FIXED_PAISE' ? String(paiseToInr(c.value)) : String(c.value));
    setMaxDiscountInr(c.maxDiscountPaise ? String(paiseToInr(c.maxDiscountPaise)) : '');
    setMinInr(String(paiseToInr(c.minOrderPaise)));
    setUsageLimit(c.usageLimit ? String(c.usageLimit) : '');
    setPerUserLimit(String(c.perUserLimit ?? 1));
    setStartsAt(c.startsAt.slice(0, 10));
    setExpiresAt(c.expiresAt.slice(0, 10));
    setSelectedCategoryIds(c.applicableCategoryIds ?? []);
    setIsActive(Boolean(c.isActive));
  }

  async function toggleActive(c: CouponRow) {
    try {
      await adminApi.patch(`/admin/coupons/${c.id}`, {
        code: c.code,
        title: c.title,
        type: c.type,
        value: c.value,
        minOrderPaise: c.minOrderPaise,
        startsAt: c.startsAt,
        expiresAt: c.expiresAt,
        isActive: !c.isActive,
      });
      await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
      showToast(c.isActive ? `Disabled ${c.code}` : `Enabled ${c.code}`);
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to toggle coupon'), 'error');
    }
  }

  return (
    <AdminShell
      title="Coupons & Promotions"
      subtitle="Create, schedule, cap, and target promotional discount codes by category"
    >
      <form onSubmit={saveCoupon} className="mb-6 space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold">
            {editingId ? `Edit Coupon (${code})` : 'Create Promotional Coupon'}
          </h2>
          {editingId ? (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-bold text-[#E85D2A] underline cursor-pointer"
            >
              Cancel edit
            </button>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <input required value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CODE (e.g. RUN20)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase" />
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Campaign Title" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold">
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED_PAISE">Fixed Off (₹)</option>
            <option value="FREE_SHIPPING">Free Shipping</option>
          </select>
          <input required disabled={type === 'FREE_SHIPPING'} type="number" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === 'PERCENTAGE' ? 'Discount %' : 'Amount (₹)'} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs disabled:opacity-40" />
          <input type="number" value={minInr} onChange={(e) => setMinInr(e.target.value)} placeholder="Min Order (₹)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input type="number" value={maxDiscountInr} onChange={(e) => setMaxDiscountInr(e.target.value)} placeholder="Max Discount Cap (₹, opt.)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input type="number" value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} placeholder="Total Usage Limit (opt.)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input type="number" min={1} value={perUserLimit} onChange={(e) => setPerUserLimit(e.target.value)} placeholder="Per-User Limit (1)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input type="date" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input type="date" required value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description (optional)" className="sm:col-span-2 h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
        </div>

        {(categories ?? []).length > 0 ? (
          <div>
            <p className="mb-1.5 text-[11px] font-bold uppercase text-[#646C68]">
              Applicable Categories (leave unchecked for site-wide)
            </p>
            <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#E2DFD7] p-2.5 text-xs">
              {(categories ?? []).map((cat) => {
                const checked = selectedCategoryIds.includes(cat.id);
                return (
                  <label key={cat.id} className="flex items-center gap-1.5 rounded-full bg-[#F7F6F2] px-2.5 py-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedCategoryIds((prev) =>
                          checked ? prev.filter((id) => id !== cat.id) : [...prev, cat.id],
                        )
                      }
                      className="accent-[#142E24]"
                    />
                    <span>{cat.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="accent-[#142E24]" />
            Coupon Active
          </label>
          <button type="submit" className="h-10 rounded-full bg-[#E85D2A] px-6 text-xs font-bold text-white cursor-pointer">
            {editingId ? 'Update Coupon' : 'Create Coupon'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
        {(coupons ?? []).map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-[#142E24] px-2.5 py-1 font-mono font-bold text-white">{c.code}</span>
                <span className="font-bold text-[#111815]">{c.title}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-700'}`}>
                  {c.isActive ? 'ACTIVE' : 'DISABLED'}
                </span>
              </div>
              <p className="mt-1 text-[#646C68]">
                {c.type === 'PERCENTAGE'
                  ? `${c.value}% Off`
                  : c.type === 'FIXED_PAISE'
                    ? `${formatInr(c.value)} Off`
                    : 'Free Shipping'}
                {c.maxDiscountPaise ? ` (Max ${formatInr(c.maxDiscountPaise)})` : ''} · Min {formatInr(c.minOrderPaise)} · Used {c.usedCount}
                {c.usageLimit ? `/${c.usageLimit}` : ''} · Per user {c.perUserLimit} · Valid till {c.expiresAt.slice(0, 10)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleActive(c)}
                className="rounded-full border border-[#D4D0C7] px-3 py-1 font-bold cursor-pointer"
              >
                {c.isActive ? 'Disable' : 'Enable'}
              </button>
              <button
                type="button"
                aria-label="Edit coupon"
                onClick={() => startEdit(c)}
                className="rounded-full border border-[#D4D0C7] p-1.5 text-[#646C68] hover:text-[#142E24] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label="Delete coupon"
                onClick={async () => {
                  try {
                    await adminApi.delete(`/admin/coupons/${c.id}`);
                    await qc.invalidateQueries({ queryKey: ['admin-coupons'] });
                    showToast('Coupon deleted');
                  } catch (err) {
                    showToast(extractAdminErrorMessage(err, 'Failed to delete coupon'), 'error');
                  }
                }}
                className="text-[#8A918D] hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}
