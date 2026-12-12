'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUp, ExternalLink, ImagePlus, Plus, Search, Trash2 } from 'lucide-react';
import { formatInr, inrToPaise, paiseToInr } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';
import { getOptionalStorefrontUrl } from '@/lib/env';

const STOREFRONT_URL = getOptionalStorefrontUrl();

interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  skuPrefix: string;
  shortDescription: string;
  description: string;
  mrpPaise: number;
  pricePaise: number;
  costPricePaise: number;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  category: { id: string; name: string };
  brand: { id: string; name: string };
  images: Array<{ id: string; url: string; sortOrder: number }>;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    pricePaise: number;
    inventory?: { quantityOnHand: number; quantityReserved: number } | null;
  }>;
}

export default function AdminProductsPage() {
  const qc = useQueryClient();
  const { showToast, confirmAction } = useAdminFeedback();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [skuPrefix, setSkuPrefix] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [mrpInr, setMrpInr] = useState('2999');
  const [priceInr, setPriceInr] = useState('2499');
  const [costInr, setCostInr] = useState('1200');
  const [initialStock, setInitialStock] = useState('20');
  const [saving, setSaving] = useState(false);

  const {
    data: productsRes,
    isLoading,
    isError,
    refetch,
  } = useQuery<{ items: AdminProductRow[] }>({
    queryKey: ['admin-products', search, statusFilter],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      return (await adminApi.get(`/admin/products?${qs.toString()}`)).data;
    },
  });

  const { data: categories } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['admin-categories'],
    queryFn: async () => (await adminApi.get('/admin/categories')).data,
  });

  const { data: brands } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['admin-brands'],
    queryFn: async () => (await adminApi.get('/admin/brands')).data,
  });

  function openCreate() {
    setEditingId(null);
    setName('');
    setSlug('');
    setSkuPrefix('');
    setShortDescription('');
    setDescription('');
    setCategoryId(categories?.[0]?.id ?? '');
    setBrandId(brands?.[0]?.id ?? '');
    setMrpInr('2999');
    setPriceInr('2499');
    setCostInr('1200');
    setInitialStock('20');
    setShowModal(true);
  }

  function openEdit(p: AdminProductRow) {
    setEditingId(p.id);
    setName(p.name);
    setSlug(p.slug);
    setSkuPrefix(p.skuPrefix);
    setShortDescription(p.shortDescription);
    setDescription(p.description);
    setCategoryId(p.category.id);
    setBrandId(p.brand.id);
    setMrpInr(String(paiseToInr(p.mrpPaise)));
    setPriceInr(String(paiseToInr(p.pricePaise)));
    setCostInr(String(paiseToInr(p.costPricePaise)));
    setShowModal(true);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        skuPrefix,
        shortDescription,
        description,
        categoryId,
        brandId,
        mrpPaise: inrToPaise(Number(mrpInr)),
        pricePaise: inrToPaise(Number(priceInr)),
        costPricePaise: inrToPaise(Number(costInr)),
        ...(!editingId
          ? {
              imageUrls: ['/images/sg-super-club-bat-1.webp'],
              variants: [
                {
                  sku: `${skuPrefix}-STD`,
                  title: 'Standard',
                  mrpPaise: inrToPaise(Number(mrpInr)),
                  pricePaise: inrToPaise(Number(priceInr)),
                  costPricePaise: inrToPaise(Number(costInr)),
                  initialStock: Number(initialStock),
                },
              ],
            }
          : {}),
      };
      if (editingId) {
        await adminApi.patch(`/admin/products/${editingId}`, payload);
        showToast('Product updated cleanly');
      } else {
        await adminApi.post('/admin/products', payload);
        showToast('Product created successfully');
      }
      setShowModal(false);
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
    } catch {
      showToast('Unable to save product. Check inputs and SKU uniqueness.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    try {
      await adminApi.patch(`/admin/products/${id}/status`, { status });
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      showToast(`Product marked as ${status.toLowerCase()}`);
    } catch {
      showToast('Failed to update product status', 'error');
    }
  }

  async function uploadImages(productId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    try {
      const form = new FormData();
      Array.from(files).forEach((f) => form.append('files', f));
      await adminApi.post(`/admin/products/${productId}/images`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      showToast('Product photos uploaded');
    } catch {
      showToast('Failed to upload product photos', 'error');
    }
  }

  async function moveImageFirst(product: AdminProductRow, imageId: string) {
    try {
      const ids = [imageId, ...product.images.filter((i) => i.id !== imageId).map((i) => i.id)];
      await adminApi.patch(`/admin/products/${product.id}/images/reorder`, { imageIds: ids });
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      showToast('Primary product image updated');
    } catch {
      showToast('Failed to reorder images', 'error');
    }
  }

  return (
    <AdminShell
      title="Product & Media Management"
      subtitle="Manage catalog items, multi-image galleries, variants, SKUs, and publish status"
      actions={
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-full bg-[#E85D2A] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Add Product
        </button>
      }
    >
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646C68]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name or SKU prefix..."
            className="h-10 w-full rounded-full border border-[#D4D0C7] bg-white pl-10 pr-4 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-full border border-[#D4D0C7] bg-white px-4 text-xs font-bold"
        >
          <option value="">All Statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
        <table className="w-full min-w-[900px] text-left text-xs">
          <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
            <tr>
              <th className="p-4">Product</th>
              <th className="p-4">Category / Brand</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock / Variants</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE6]">
            {isLoading ? <TableSkeletonRows cols={6} rows={5} /> : null}
            {isError ? (
              <TableErrorRow
                cols={6}
                message="Could not load products from the backend API."
                onRetry={() => refetch()}
              />
            ) : null}
            {!isLoading && !isError && (productsRes?.items ?? []).length === 0 ? (
              <TableEmptyRow cols={6} message="No products match the current search or status filter." />
            ) : null}
            {(productsRes?.items ?? []).map((p) => {
              const totalStock = p.variants.reduce(
                (s, v) => s + (v.inventory?.quantityOnHand ?? 0),
                0,
              );
              return (
                <tr key={p.id}>
                  <td className="p-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.images[0]?.url ?? '/images/campus-cr-guide-1.webp'}
                        alt={p.name}
                        className="h-12 w-12 rounded-xl bg-[#F4F2EC] object-cover"
                      />
                      <div>
                        <p className="font-bold text-[#111815]">{p.name}</p>
                        <p className="font-mono text-[11px] text-[#646C68]">{p.skuPrefix}</p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-bold text-[#142E24]">
                            <ImagePlus className="h-3 w-3" /> Upload Photos
                            <input
                              type="file"
                              multiple
                              accept="image/png,image/jpeg,image/webp"
                              className="hidden"
                              onChange={(e) => uploadImages(p.id, e.target.files)}
                            />
                          </label>
                          {p.images.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => moveImageFirst(p, p.images[1]!.id)}
                              className="inline-flex items-center gap-0.5 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                            >
                              <ArrowUp className="h-2.5 w-2.5" /> Swap Primary
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <p className="font-semibold">{p.category.name}</p>
                    <p className="text-[#646C68]">{p.brand.name}</p>
                  </td>
                  <td className="p-4 font-mono font-bold text-[#142E24]">
                    {formatInr(p.pricePaise)}
                  </td>
                  <td className="p-4">
                    <span className="font-mono font-bold">{totalStock}</span> units ({p.variants.length} SKUs)
                  </td>
                  <td className="p-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        p.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.status === 'DRAFT'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-neutral-200 text-neutral-700'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <div className="flex justify-end gap-1.5">
                      {p.status === 'PUBLISHED' && STOREFRONT_URL ? (
                        <a
                          href={`${STOREFRONT_URL}/products/${p.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[#D4D0C7] px-2.5 py-1 font-bold text-[#142E24] hover:bg-[#EFECE6]"
                          title="Open in Storefront"
                        >
                          Store <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="rounded-full border border-[#D4D0C7] px-3 py-1 font-bold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateStatus(p.id, p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED')
                        }
                        className="rounded-full bg-[#142E24] px-3 py-1 font-bold text-white cursor-pointer"
                      >
                        {p.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: 'Archive Product?',
                            message: `Archive "${p.name}"? It will be hidden from the storefront catalog while preserving order history.`,
                            confirmText: 'Archive Product',
                            destructive: true,
                            onConfirm: () => updateStatus(p.id, 'ARCHIVED'),
                          })
                        }
                        className="rounded-full border border-red-200 p-1.5 text-red-600 cursor-pointer"
                        title="Archive product"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveProduct}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 space-y-4"
          >
            <h2 className="text-lg font-extrabold">
              {editingId ? 'Edit Product' : 'Create New Product'}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Product Name"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="URL Slug (e.g. apex-pro-cricket-pads)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                required
                value={skuPrefix}
                onChange={(e) => setSkuPrefix(e.target.value)}
                placeholder="SKU Prefix (e.g. WC-PAD-01)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              >
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              >
                {(brands ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <input
                required
                type="number"
                value={mrpInr}
                onChange={(e) => setMrpInr(e.target.value)}
                placeholder="MRP (INR)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                required
                type="number"
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                placeholder="Selling Price (INR)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                required
                type="number"
                value={costInr}
                onChange={(e) => setCostInr(e.target.value)}
                placeholder="Cost Price (INR)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              {!editingId ? (
                <input
                  required
                  type="number"
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                  placeholder="Initial Stock Qty"
                  className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
                />
              ) : null}
            </div>
            <input
              required
              value={shortDescription}
              onChange={(e) => setShortDescription(e.target.value)}
              placeholder="Short description (min 10 chars)"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Full engineering & specification description (min 20 chars)"
              className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-full border border-[#D4D0C7] px-5 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-full bg-[#142E24] px-6 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminShell>
  );
}
