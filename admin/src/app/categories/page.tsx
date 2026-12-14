'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useAdminFeedback } from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  imageUrl?: string | null;
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  parentId?: string | null;
  parent?: { name: string } | null;
  _count: { products: number; children: number };
}

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  country?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  isFeatured: boolean;
  isActive: boolean;
  _count: { products: number };
}

export default function AdminCategoriesAndBrandsPage() {
  const qc = useQueryClient();
  const { showToast, confirmAction } = useAdminFeedback();

  // Category state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [parentId, setParentId] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catFeatured, setCatFeatured] = useState(false);
  const [catActive, setCatActive] = useState(true);

  // Brand state
  const [editingBrandId, setEditingBrandId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState('');
  const [brandSlug, setBrandSlug] = useState('');
  const [brandCountry, setBrandCountry] = useState('');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandBannerUrl, setBrandBannerUrl] = useState('');
  const [brandDesc, setBrandDesc] = useState('');
  const [brandFeatured, setBrandFeatured] = useState(true);
  const [brandActive, setBrandActive] = useState(true);

  const { data: categories } = useQuery<CategoryRow[]>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await adminApi.get('/admin/categories')).data,
  });

  const { data: brands } = useQuery<BrandRow[]>({
    queryKey: ['admin-brands'],
    queryFn: async () => (await adminApi.get('/admin/brands')).data,
  });

  function resetCategoryForm() {
    setEditingCatId(null);
    setCatName('');
    setCatSlug('');
    setParentId('');
    setCatImageUrl('');
    setCatDesc('');
    setCatSortOrder('0');
    setCatFeatured(false);
    setCatActive(true);
  }

  async function saveCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        name: catName,
        slug:
          (catSlug || catName)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, ''),
        parentId: parentId || null,
        imageUrl: catImageUrl || undefined,
        description: catDesc || undefined,
        sortOrder: Number(catSortOrder || 0),
        isFeatured: catFeatured,
        isActive: catActive,
      };
      if (editingCatId) {
        await adminApi.patch(`/admin/categories/${editingCatId}`, payload);
        showToast('Category updated');
      } else {
        await adminApi.post('/admin/categories', payload);
        showToast('Category created');
      }
      resetCategoryForm();
      await qc.invalidateQueries({ queryKey: ['admin-categories'] });
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to save category (check unique slug)'), 'error');
    }
  }

  function resetBrandForm() {
    setEditingBrandId(null);
    setBrandName('');
    setBrandSlug('');
    setBrandCountry('');
    setBrandLogoUrl('');
    setBrandBannerUrl('');
    setBrandDesc('');
    setBrandFeatured(true);
    setBrandActive(true);
  }

  async function saveBrand(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        name: brandName,
        slug:
          (brandSlug || brandName)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, ''),
        country: brandCountry || undefined,
        logoUrl: brandLogoUrl || undefined,
        bannerUrl: brandBannerUrl || undefined,
        description: brandDesc || undefined,
        isFeatured: brandFeatured,
        isActive: brandActive,
      };
      if (editingBrandId) {
        await adminApi.patch(`/admin/brands/${editingBrandId}`, payload);
        showToast('Brand updated');
      } else {
        await adminApi.post('/admin/brands', payload);
        showToast('Brand created');
      }
      resetBrandForm();
      await qc.invalidateQueries({ queryKey: ['admin-brands'] });
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to save brand (check unique slug)'), 'error');
    }
  }

  return (
    <AdminShell
      title="Categories & Brands"
      subtitle="Manage sports disciplines, unlimited subcategories, sorting, media, and partner brands"
    >
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Categories */}
        <div className="space-y-4">
          <form onSubmit={saveCategory} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">
                {editingCatId ? 'Edit Category' : 'Add Category / Subcategory'}
              </h2>
              {editingCatId ? (
                <button
                  type="button"
                  onClick={resetCategoryForm}
                  className="text-xs font-bold text-[#E85D2A] underline cursor-pointer"
                >
                  Cancel edit
                </button>
              ) : null}
            </div>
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
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              >
                <option value="">Top-Level Category (Root)</option>
                {(categories ?? [])
                  .filter((c) => c.id !== editingCatId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      Parent: {c.name}
                    </option>
                  ))}
              </select>
              <input
                type="number"
                value={catSortOrder}
                onChange={(e) => setCatSortOrder(e.target.value)}
                placeholder="Sort Order (0)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
            </div>
            <input
              value={catImageUrl}
              onChange={(e) => setCatImageUrl(e.target.value)}
              placeholder="Category Image URL (optional)"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <input
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short description (optional)"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" checked={catFeatured} onChange={(e) => setCatFeatured(e.target.checked)} className="accent-[#142E24]" />
                Featured
              </label>
              <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" checked={catActive} onChange={(e) => setCatActive(e.target.checked)} className="accent-[#142E24]" />
                Active
              </label>
            </div>
            <button type="submit" className="rounded-full bg-[#142E24] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              {editingCatId ? 'Update Category' : 'Save Category'}
            </button>
          </form>

          <div className="max-h-[460px] overflow-y-auto rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(categories ?? []).map((c) => (
              <div key={c.id} className="flex items-center justify-between p-3.5">
                <div>
                  <p className="font-bold text-[#111815]">
                    {c.parent ? `${c.parent.name} → ` : ''}
                    {c.name}
                    {!c.isActive ? ' (Inactive)' : ''}
                  </p>
                  <p className="font-mono text-[11px] text-[#646C68]">
                    /{c.slug} · {c._count.products} products · Sort #{c.sortOrder}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Edit category"
                    onClick={() => {
                      setEditingCatId(c.id);
                      setCatName(c.name);
                      setCatSlug(c.slug);
                      setParentId(c.parentId ?? '');
                      setCatImageUrl(c.imageUrl ?? '');
                      setCatDesc(c.description ?? '');
                      setCatSortOrder(String(c.sortOrder ?? 0));
                      setCatFeatured(Boolean(c.isFeatured));
                      setCatActive(Boolean(c.isActive));
                    }}
                    className="text-[#646C68] hover:text-[#142E24] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete category"
                    onClick={() =>
                      confirmAction({
                        title: `Delete "${c.name}"?`,
                        message: 'Categories linked to products or child categories cannot be removed until reassigned.',
                        confirmText: 'Delete Category',
                        destructive: true,
                        onConfirm: async () => {
                          await adminApi.delete(`/admin/categories/${c.id}`);
                          await qc.invalidateQueries({ queryKey: ['admin-categories'] });
                          showToast('Category deleted');
                        },
                      })
                    }
                    className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Brands */}
        <div className="space-y-4">
          <form onSubmit={saveBrand} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold">
                {editingBrandId ? 'Edit Sports Brand' : 'Add Sports Brand'}
              </h2>
              {editingBrandId ? (
                <button
                  type="button"
                  onClick={resetBrandForm}
                  className="text-xs font-bold text-[#E85D2A] underline cursor-pointer"
                >
                  Cancel edit
                </button>
              ) : null}
            </div>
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
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input
                value={brandLogoUrl}
                onChange={(e) => setBrandLogoUrl(e.target.value)}
                placeholder="Logo URL (optional)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={brandBannerUrl}
                onChange={(e) => setBrandBannerUrl(e.target.value)}
                placeholder="Banner URL (optional)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
            </div>
            <input
              value={brandDesc}
              onChange={(e) => setBrandDesc(e.target.value)}
              placeholder="Brand story / positioning (optional)"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <div className="flex gap-4 text-xs">
              <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" checked={brandFeatured} onChange={(e) => setBrandFeatured(e.target.checked)} className="accent-[#142E24]" />
                Featured
              </label>
              <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
                <input type="checkbox" checked={brandActive} onChange={(e) => setBrandActive(e.target.checked)} className="accent-[#142E24]" />
                Active
              </label>
            </div>
            <button type="submit" className="rounded-full bg-[#E85D2A] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              {editingBrandId ? 'Update Brand' : 'Save Brand'}
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
            {(brands ?? []).map((b) => (
              <div key={b.id} className="flex items-center justify-between p-3.5">
                <div>
                  <p className="font-bold text-[#111815]">
                    {b.name} {!b.isActive ? '(Inactive)' : ''}
                  </p>
                  <p className="text-[11px] text-[#646C68]">
                    {b.country ?? 'Global'} · {b._count.products} products
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Edit brand"
                    onClick={() => {
                      setEditingBrandId(b.id);
                      setBrandName(b.name);
                      setBrandSlug(b.slug);
                      setBrandCountry(b.country ?? '');
                      setBrandLogoUrl(b.logoUrl ?? '');
                      setBrandBannerUrl(b.bannerUrl ?? '');
                      setBrandDesc(b.description ?? '');
                      setBrandFeatured(Boolean(b.isFeatured));
                      setBrandActive(Boolean(b.isActive));
                    }}
                    className="text-[#646C68] hover:text-[#142E24] cursor-pointer"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete brand"
                    onClick={() =>
                      confirmAction({
                        title: `Delete "${b.name}"?`,
                        message: 'Brands with assigned products must have products reassigned before deletion.',
                        confirmText: 'Delete Brand',
                        destructive: true,
                        onConfirm: async () => {
                          await adminApi.delete(`/admin/brands/${b.id}`);
                          await qc.invalidateQueries({ queryKey: ['admin-brands'] });
                          showToast('Brand deleted');
                        },
                      })
                    }
                    className="text-[#8A918D] hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
