'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatInr, inrToPaise, paiseToInr } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';
import { getOptionalStorefrontUrl } from '@/lib/env';

const STOREFRONT_URL = getOptionalStorefrontUrl();

interface AdminProductVariant {
  id: string;
  sku: string;
  title: string;
  size?: string | null;
  color?: string | null;
  colorHex?: string | null;
  weight?: string | null;
  mrpPaise: number;
  pricePaise: number;
  costPricePaise: number;
  inventory?: { quantityOnHand: number; quantityReserved: number } | null;
}

interface AdminProductImage {
  id: string;
  url: string;
  altText?: string | null;
  sortOrder: number;
}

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
  gstRateBps: number;
  hsnCode: string;
  weightGrams?: number | null;
  warrantyInfo?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  specifications?: Record<string, string> | null;
  isFeatured: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  category: { id: string; name: string };
  brand: { id: string; name: string };
  images: AdminProductImage[];
  variants: AdminProductVariant[];
}

interface VariantDraft {
  id?: string;
  sku: string;
  title: string;
  size: string;
  color: string;
  colorHex: string;
  weight: string;
  mrpInr: string;
  priceInr: string;
  costInr: string;
  initialStock: string;
}

export default function AdminProductsPage() {
  const qc = useQueryClient();
  const { showToast, confirmAction } = useAdminFeedback();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductRow | null>(null);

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
  const [gstRateBps, setGstRateBps] = useState('1800');
  const [hsnCode, setHsnCode] = useState('95069990');
  const [warrantyInfo, setWarrantyInfo] = useState('');
  const [metaTitle, setMetaTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [specsText, setSpecsText] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('PUBLISHED');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isTrending, setIsTrending] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [createImageUrlsText, setCreateImageUrlsText] = useState('');
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([]);
  const [newVariant, setNewVariant] = useState<VariantDraft>({
    sku: '',
    title: '',
    size: '',
    color: '',
    colorHex: '',
    weight: '',
    mrpInr: '2999',
    priceInr: '2499',
    costInr: '1200',
    initialStock: '10',
  });
  const [attachUrlInput, setAttachUrlInput] = useState('');
  const [saving, setSaving] = useState(false);

  const {
    data: productsRes,
    isLoading,
    isError,
    refetch,
  } = useQuery<{
    items: AdminProductRow[];
    meta?: { total: number; page: number; totalPages: number };
  }>({
    queryKey: ['admin-products', search, statusFilter, page],
    queryFn: async () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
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

  useEffect(() => {
    if (!editingProduct && showModal) {
      if (!categoryId && categories?.[0]?.id) setCategoryId(categories[0].id);
      if (!brandId && brands?.[0]?.id) setBrandId(brands[0].id);
    }
  }, [editingProduct, showModal, categoryId, brandId, categories, brands]);

  function openCreate() {
    setEditingProduct(null);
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
    setGstRateBps('1800');
    setHsnCode('95069990');
    setWarrantyInfo('');
    setMetaTitle('');
    setMetaDescription('');
    setSpecsText('');
    setStatus('PUBLISHED');
    setIsFeatured(false);
    setIsTrending(false);
    setIsBestSeller(false);
    setIsNewArrival(true);
    setCreateImageUrlsText('');
    setVariantDrafts([
      {
        sku: '',
        title: 'Standard',
        size: 'Standard',
        color: '',
        colorHex: '',
        weight: '',
        mrpInr: '2999',
        priceInr: '2499',
        costInr: '1200',
        initialStock: '20',
      },
    ]);
    setShowModal(true);
  }

  function openEdit(p: AdminProductRow) {
    setEditingProduct(p);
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
    setGstRateBps(String(p.gstRateBps ?? 1800));
    setHsnCode(p.hsnCode || '95069990');
    setWarrantyInfo(p.warrantyInfo ?? '');
    setMetaTitle(p.metaTitle ?? '');
    setMetaDescription(p.metaDescription ?? '');
    setSpecsText(
      p.specifications
        ? Object.entries(p.specifications)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')
        : '',
    );
    setStatus(p.status);
    setIsFeatured(Boolean(p.isFeatured));
    setIsTrending(Boolean(p.isTrending));
    setIsBestSeller(Boolean(p.isBestSeller));
    setIsNewArrival(Boolean(p.isNewArrival));
    setAttachUrlInput('');
    setNewVariant({
      sku: `${p.skuPrefix}-V${p.variants.length + 1}`,
      title: '',
      size: '',
      color: '',
      colorHex: '',
      weight: '',
      mrpInr: String(paiseToInr(p.mrpPaise)),
      priceInr: String(paiseToInr(p.pricePaise)),
      costInr: String(paiseToInr(p.costPricePaise)),
      initialStock: '10',
    });
    setShowModal(true);
  }

  function parseSpecs(): Record<string, string> | undefined {
    const entries = specsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx === -1) return null;
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()] as const;
      })
      .filter((entry): entry is readonly [string, string] => Boolean(entry && entry[0]));
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedSpecs = parseSpecs();
      const basePayload = {
        name,
        slug:
          (slug || name)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, ''),
        skuPrefix,
        shortDescription,
        description,
        categoryId,
        brandId,
        mrpPaise: inrToPaise(Number(mrpInr)),
        pricePaise: inrToPaise(Number(priceInr)),
        costPricePaise: inrToPaise(Number(costInr)),
        gstRateBps: Number(gstRateBps),
        hsnCode,
        warrantyInfo: warrantyInfo || undefined,
        metaTitle: metaTitle || undefined,
        metaDescription: metaDescription || undefined,
        specifications: parsedSpecs,
        status,
        isFeatured,
        isTrending,
        isBestSeller,
        isNewArrival,
      };

      if (editingProduct) {
        await adminApi.patch(`/admin/products/${editingProduct.id}`, basePayload);
        showToast('Product updated cleanly');
      } else {
        const imageUrls = createImageUrlsText
          .split('\n')
          .map((u) => u.trim())
          .filter(Boolean);
        const variantsPayload = variantDrafts.map((v, idx) => ({
          sku: v.sku.trim() || `${skuPrefix.trim()}-${idx + 1}`,
          title: v.title.trim() || 'Standard',
          size: v.size.trim() || undefined,
          color: v.color.trim() || undefined,
          colorHex: v.colorHex.trim() || undefined,
          weight: v.weight.trim() || undefined,
          mrpPaise: inrToPaise(Number(v.mrpInr || mrpInr)),
          pricePaise: inrToPaise(Number(v.priceInr || priceInr)),
          costPricePaise: inrToPaise(Number(v.costInr || costInr)),
          initialStock: Number(v.initialStock || 0),
        }));
        await adminApi.post('/admin/products', {
          ...basePayload,
          ...(imageUrls.length > 0 ? { imageUrls } : {}),
          variants: variantsPayload,
        });
        showToast('Product created successfully');
      }
      setShowModal(false);
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
    } catch (err) {
      showToast(
        extractAdminErrorMessage(err, 'Unable to save product. Check inputs and SKU uniqueness.'),
        'error',
      );
    } finally {
      setSaving(false);
    }
  }

  async function refreshEditingProduct(productId: string) {
    const res = await qc.fetchQuery<{ items: AdminProductRow[] }>({
      queryKey: ['admin-products', search, statusFilter, page],
      queryFn: async () => {
        const qs = new URLSearchParams({ page: String(page), limit: '25' });
        if (search) qs.set('search', search);
        if (statusFilter) qs.set('status', statusFilter);
        return (await adminApi.get(`/admin/products?${qs.toString()}`)).data;
      },
    });
    const updated = res.items.find((item) => item.id === productId);
    if (updated) setEditingProduct(updated);
  }

  async function addVariantToEditingProduct() {
    if (!editingProduct || !newVariant.sku.trim() || !newVariant.title.trim()) return;
    try {
      await adminApi.post('/admin/variants', {
        productId: editingProduct.id,
        sku: newVariant.sku.trim(),
        title: newVariant.title.trim(),
        size: newVariant.size.trim() || undefined,
        color: newVariant.color.trim() || undefined,
        colorHex: newVariant.colorHex.trim() || undefined,
        weight: newVariant.weight.trim() || undefined,
        mrpPaise: inrToPaise(Number(newVariant.mrpInr)),
        pricePaise: inrToPaise(Number(newVariant.priceInr)),
        costPricePaise: inrToPaise(Number(newVariant.costInr)),
        initialStock: Number(newVariant.initialStock || 0),
      });
      await refreshEditingProduct(editingProduct.id);
      setNewVariant({
        ...newVariant,
        sku: `${editingProduct.skuPrefix}-V${editingProduct.variants.length + 2}`,
        title: '',
      });
      showToast('Variant added');
    } catch {
      showToast('Failed to add variant (verify unique SKU and valid prices)', 'error');
    }
  }

  async function removeVariant(variantId: string) {
    if (!editingProduct) return;
    try {
      await adminApi.delete(`/admin/variants/${variantId}`);
      await refreshEditingProduct(editingProduct.id);
      showToast('Variant deleted');
    } catch {
      showToast('Cannot delete variant linked to existing orders', 'error');
    }
  }

  async function updateStatus(id: string, nextStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') {
    try {
      await adminApi.patch(`/admin/products/${id}/status`, { status: nextStatus });
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      showToast(`Product marked as ${nextStatus.toLowerCase()}`);
    } catch {
      showToast('Failed to update product status', 'error');
    }
  }

  async function deleteProduct(id: string) {
    try {
      await adminApi.delete(`/admin/products/${id}`);
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      showToast('Product removed / archived cleanly');
    } catch {
      showToast('Failed to remove product', 'error');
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
      if (editingProduct?.id === productId) await refreshEditingProduct(productId);
      showToast('Product photos uploaded to media storage');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Upload failed (verify Cloudinary configuration or paste HTTPS URL)';
      showToast(Array.isArray(msg) ? msg.join(', ') : msg, 'error');
    }
  }

  async function attachImageUrl(productId: string) {
    if (!attachUrlInput.trim()) return;
    try {
      await adminApi.post(`/admin/products/${productId}/images/url`, {
        url: attachUrlInput.trim(),
        altText: name,
      });
      setAttachUrlInput('');
      await refreshEditingProduct(productId);
      showToast('Image URL attached');
    } catch {
      showToast('Failed to attach image URL', 'error');
    }
  }

  async function reorderImages(product: AdminProductRow, imageIds: string[]) {
    try {
      await adminApi.patch(`/admin/products/${product.id}/images/reorder`, { imageIds });
      await qc.invalidateQueries({ queryKey: ['admin-products'] });
      if (editingProduct?.id === product.id) await refreshEditingProduct(product.id);
      showToast('Gallery order updated');
    } catch {
      showToast('Failed to reorder images', 'error');
    }
  }

  async function deleteImage(productId: string, imageId: string) {
    try {
      await adminApi.delete(`/admin/products/${productId}/images/${imageId}`);
      await refreshEditingProduct(productId);
      showToast('Product image removed');
    } catch {
      showToast('Failed to delete image', 'error');
    }
  }

  return (
    <AdminShell
      title="Product & Media Management"
      subtitle="Manage catalog items, multi-image galleries, variants, SEO, GST/HSN, and publish status"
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
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by product name or SKU prefix..."
            className="h-10 w-full rounded-full border border-[#D4D0C7] bg-white pl-10 pr-4 text-xs"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-full border border-[#D4D0C7] bg-white px-4 text-xs font-bold"
        >
          <option value="">All Statuses</option>
          <option value="PUBLISHED">Published</option>
          <option value="DRAFT">Draft</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
        <table className="w-full min-w-[920px] text-left text-xs">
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
                        src={p.images[0]?.url || '/images/product-placeholder.svg'}
                        alt={p.name}
                        className="h-12 w-12 rounded-xl bg-[#F4F2EC] object-cover"
                      />
                      <div>
                        <p className="font-bold text-[#111815]">{p.name}</p>
                        <p className="font-mono text-[11px] text-[#646C68]">{p.skuPrefix}</p>
                        <label className="mt-1 inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-bold text-[#142E24]">
                          <ImagePlus className="h-3 w-3" /> Upload Photos
                          <input
                            type="file"
                            multiple
                            accept="image/png,image/jpeg,image/webp,image/avif"
                            className="hidden"
                            onChange={(e) => uploadImages(p.id, e.target.files)}
                          />
                        </label>
                      </div>
                    </div>
                  </td>
                  <td className="p-4">
                    <p className="font-semibold">{p.category.name}</p>
                    <p className="text-[#646C68]">{p.brand.name}</p>
                  </td>
                  <td className="p-4 font-mono font-bold text-[#142E24]">
                    {formatInr(p.pricePaise)}
                    {p.mrpPaise > p.pricePaise ? (
                      <span className="block text-[10px] text-[#8A918D] line-through">
                        {formatInr(p.mrpPaise)}
                      </span>
                    ) : null}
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
                        className="inline-flex items-center gap-1 rounded-full border border-[#D4D0C7] px-3 py-1 font-bold cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit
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
                            title: 'Delete or Archive Product?',
                            message: `Remove "${p.name}"? Products with existing orders are automatically archived cleanly; unused products are permanently deleted.`,
                            confirmText: 'Remove Product',
                            destructive: true,
                            onConfirm: () => deleteProduct(p.id),
                          })
                        }
                        className="rounded-full border border-red-200 p-1.5 text-red-600 cursor-pointer"
                        title="Delete / Archive product"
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

      {productsRes?.meta && productsRes.meta.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-end gap-2 text-xs">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-full border border-[#D4D0C7] bg-white px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
          >
            Previous
          </button>
          <span className="font-mono text-[#646C68]">
            Page {productsRes.meta.page} / {productsRes.meta.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= productsRes.meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-full border border-[#D4D0C7] bg-white px-3 py-1.5 font-bold disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      ) : null}

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveProduct}
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <h2 className="text-lg font-extrabold">
                {editingProduct ? `Edit Product — ${editingProduct.name}` : 'Create New Product'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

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
                placeholder="SKU Prefix (e.g. SM-PRO-01)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold"
              >
                <option value="PUBLISHED">Status: PUBLISHED</option>
                <option value="DRAFT">Status: DRAFT</option>
                <option value="ARCHIVED">Status: ARCHIVED</option>
              </select>
              <select
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              >
                {!categoryId ? <option value="">Select Category...</option> : null}
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <select
                required
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              >
                {!brandId ? <option value="">Select Brand...</option> : null}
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
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={gstRateBps}
                  onChange={(e) => setGstRateBps(e.target.value)}
                  className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
                >
                  <option value="500">GST 5%</option>
                  <option value="1200">GST 12%</option>
                  <option value="1800">GST 18%</option>
                  <option value="2800">GST 28%</option>
                </select>
                <input
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  placeholder="HSN Code"
                  className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              {[
                { label: 'Featured', checked: isFeatured, set: setIsFeatured },
                { label: 'Trending', checked: isTrending, set: setIsTrending },
                { label: 'Best Seller', checked: isBestSeller, set: setIsBestSeller },
                { label: 'New Arrival', checked: isNewArrival, set: setIsNewArrival },
              ].map((flag) => (
                <label key={flag.label} className="flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={flag.checked}
                    onChange={(e) => flag.set(e.target.checked)}
                    className="accent-[#142E24]"
                  />
                  {flag.label}
                </label>
              ))}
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

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={warrantyInfo}
                onChange={(e) => setWarrantyInfo(e.target.value)}
                placeholder="Warranty Info (optional)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={metaTitle}
                onChange={(e) => setMetaTitle(e.target.value)}
                placeholder="SEO Meta Title (optional)"
                className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
              <input
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder="SEO Meta Description (optional)"
                className="sm:col-span-2 h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
              />
            </div>

            <textarea
              rows={2}
              value={specsText}
              onChange={(e) => setSpecsText(e.target.value)}
              placeholder="Specifications (one per line, e.g. Willow Grade: Grade 1 English Willow)"
              className="w-full rounded-xl border border-[#D4D0C7] p-3 font-mono text-xs"
            />

            {!editingProduct ? (
              <div className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[#142E24]">Initial Variants &amp; Stock</p>
                  <button
                    type="button"
                    onClick={() =>
                      setVariantDrafts((prev) => [
                        ...prev,
                        {
                          sku: '',
                          title: '',
                          size: '',
                          color: '',
                          colorHex: '',
                          weight: '',
                          mrpInr,
                          priceInr,
                          costInr,
                          initialStock: '10',
                        },
                      ])
                    }
                    className="rounded-full bg-[#142E24] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                  >
                    + Add Variant Row
                  </button>
                </div>
                {variantDrafts.map((v, idx) => (
                  <div key={idx} className="grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-6">
                    <input
                      value={v.sku}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row)),
                        )
                      }
                      placeholder="SKU"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      value={v.title}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, title: e.target.value } : row)),
                        )
                      }
                      placeholder="Title (e.g. UK 9)"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      value={v.size}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, size: e.target.value } : row)),
                        )
                      }
                      placeholder="Size"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      value={v.color}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, color: e.target.value } : row)),
                        )
                      }
                      placeholder="Color"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      type="number"
                      value={v.priceInr}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, priceInr: e.target.value } : row)),
                        )
                      }
                      placeholder="Price ₹"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      type="number"
                      value={v.initialStock}
                      onChange={(e) =>
                        setVariantDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, initialStock: e.target.value } : row)),
                        )
                      }
                      placeholder="Stock"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                  </div>
                ))}
                <textarea
                  rows={2}
                  value={createImageUrlsText}
                  onChange={(e) => setCreateImageUrlsText(e.target.value)}
                  placeholder="Optional product image URLs (one HTTPS/Cloudinary URL per line; leave blank to upload after creation)"
                  className="w-full rounded-xl border border-[#D4D0C7] bg-white p-2.5 text-xs"
                />
              </div>
            ) : (
              <div className="space-y-4">
                {/* Media Gallery Manager */}
                <div className="rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#142E24]">Product Images ({editingProduct.images.length})</p>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#142E24] px-3 py-1.5 text-[11px] font-bold text-white">
                      <ImagePlus className="h-3.5 w-3.5" /> Upload Cloudinary Photos
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/avif"
                        className="hidden"
                        onChange={(e) => uploadImages(editingProduct.id, e.target.files)}
                      />
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={attachUrlInput}
                      onChange={(e) => setAttachUrlInput(e.target.value)}
                      placeholder="Attach hosted image URL (https://...)"
                      className="h-9 flex-1 rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => attachImageUrl(editingProduct.id)}
                      className="h-9 rounded-xl bg-[#D95D39] px-3 text-xs font-bold text-white cursor-pointer"
                    >
                      Attach URL
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {editingProduct.images.map((img, idx) => (
                      <div key={img.id} className="rounded-xl border border-[#E2DFD7] bg-white p-2 text-[11px]">
                        <img src={img.url} alt={img.altText ?? editingProduct.name} className="aspect-square w-full rounded-lg object-cover" />
                        <div className="mt-2 flex items-center justify-between">
                          <div className="flex gap-1">
                            {idx > 0 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const ids = editingProduct.images.map((i) => i.id);
                                  [ids[idx - 1], ids[idx]] = [ids[idx]!, ids[idx - 1]!];
                                  void reorderImages(editingProduct, ids);
                                }}
                                className="rounded bg-[#EFECE6] p-1 cursor-pointer"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                            ) : null}
                            {idx < editingProduct.images.length - 1 ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const ids = editingProduct.images.map((i) => i.id);
                                  [ids[idx + 1], ids[idx]] = [ids[idx]!, ids[idx + 1]!];
                                  void reorderImages(editingProduct, ids);
                                }}
                                className="rounded bg-[#EFECE6] p-1 cursor-pointer"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteImage(editingProduct.id, img.id)}
                            className="text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Variant Manager */}
                <div className="rounded-2xl border border-[#E2DFD7] bg-[#F7F6F2] p-4 space-y-3">
                  <p className="text-xs font-extrabold text-[#142E24]">Variants &amp; SKUs ({editingProduct.variants.length})</p>
                  <div className="space-y-1.5">
                    {editingProduct.variants.map((v) => (
                      <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs">
                        <div>
                          <span className="font-mono font-bold text-[#142E24]">{v.sku}</span> ·{' '}
                          <span className="font-semibold">{v.title}</span>
                          {v.size ? ` · ${v.size}` : ''}
                          {v.color ? ` · ${v.color}` : ''}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold">{formatInr(v.pricePaise)}</span>
                          <span className="text-[#646C68]">
                            Stock: {v.inventory?.quantityOnHand ?? 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeVariant(v.id)}
                            className="text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-6">
                    <input
                      value={newVariant.sku}
                      onChange={(e) => setNewVariant({ ...newVariant, sku: e.target.value })}
                      placeholder="New SKU"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      value={newVariant.title}
                      onChange={(e) => setNewVariant({ ...newVariant, title: e.target.value })}
                      placeholder="Variant Title"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      value={newVariant.size}
                      onChange={(e) => setNewVariant({ ...newVariant, size: e.target.value })}
                      placeholder="Size"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      type="number"
                      value={newVariant.priceInr}
                      onChange={(e) => setNewVariant({ ...newVariant, priceInr: e.target.value })}
                      placeholder="Price ₹"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <input
                      type="number"
                      value={newVariant.initialStock}
                      onChange={(e) => setNewVariant({ ...newVariant, initialStock: e.target.value })}
                      placeholder="Stock"
                      className="h-9 rounded-lg border border-[#D4D0C7] px-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={addVariantToEditingProduct}
                      className="h-9 rounded-lg bg-[#142E24] text-xs font-bold text-white cursor-pointer"
                    >
                      Add Variant
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 border-t border-[#EFECE6] pt-3">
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
