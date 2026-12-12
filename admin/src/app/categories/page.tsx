'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  parent?: { name: string } | null;
  _count: { products: number; children: number };
}

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  country?: string | null;
  _count: { products: number };
}

export default function AdminCategoriesAndBrandsPage() {
  const qc = useQueryClient();
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [parentId, setParentId] = useState('');

  const [brandName, setBrandName] = useState('');
  const [brandSlug, setBrandSlug] = useState('');
  const [brandCountry, setBrandCountry] = useState('');

  const { data: categories } = useQuery<CategoryRow[]>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await adminApi.get('/admin/categories')).data,
  });

  const { data: brands } = useQuery<BrandRow[]>({
    queryKey: ['admin-brands'],
    queryFn: async () => (await adminApi.get('/admin/brands')).data,
  });

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    await adminApi.post('/admin/categories', {
      name: catName,
      slug: catSlug || catName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      parentId: parentId || null,
    });
    setCatName('');
    setCatSlug('');
    setParentId('');
    await qc.invalidateQueries({ queryKey: ['admin-categories'] });
  }

  async function createBrand(e: React.FormEvent) {
    e.preventDefault();
    await adminApi.post('/admin/brands', {
      name: brandName,
      slug: brandSlug || brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      country: brandCountry || undefined,
      isFeatured: true,
    });
    setBrandName('');
    setBrandSlug('');
    setBrandCountry('');
    await qc.invalidateQueries({ queryKey: ['admin-brands'] });
  }

  return (
    <AdminShell
      title="Categories & Brands"
      subtitle="Manage 15+ root disciplines, unlimited subcategories, and partner sports brands"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <form onSubmit={createCategory} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Add Category / Subcategory</h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Category Name"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
                placeholder="Slug (auto if blank)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
            </div>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              <option value="">Top-Level Category (Root)</option>
              {(categories ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  Parent: {c.name}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-full bg-[#142E24] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              Save Category
            </button>
          </form>

          <div className="max-h-[460px] overflow-y-auto rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(categories ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between p-3.5">
                <div>
                  <p className="font-bold text-[#111815]">
                    {c.parent ? `${c.parent.name} → ` : ''}
                    {c.name}
                  </p>
                  <p className="font-mono text-[11px] text-[#646C68]">
                    /{c.slug} · {c._count.products} products
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.delete(`/admin/categories/${c.id}`);
                    await qc.invalidateQueries({ queryKey: ['admin-categories'] });
                  }}
                  className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <form onSubmit={createBrand} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <h2 className="text-sm font-extrabold">Add Sports Brand</h2>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <input
                required
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Brand Name"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={brandSlug}
                onChange={(e) => setBrandSlug(e.target.value)}
                placeholder="Slug"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={brandCountry}
                onChange={(e) => setBrandCountry(e.target.value)}
                placeholder="Country"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
            </div>
            <button type="submit" className="rounded-full bg-[#E85D2A] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              Save Brand
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(brands ?? []).map((b) => (
              <div key={b.id} className="flex items-center justify-between p-3.5">
                <div>
                  <p className="font-bold text-[#111815]">{b.name}</p>
                  <p className="text-[11px] text-[#646C68]">
                    {b.country ?? 'Global'} · {b._count.products} products
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await adminApi.delete(`/admin/brands/${b.id}`);
                    await qc.invalidateQueries({ queryKey: ['admin-brands'] });
                  }}
                  className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
