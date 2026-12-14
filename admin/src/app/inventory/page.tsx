'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Pencil, Plus, X } from 'lucide-react';
import { formatInr, inrToPaise } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi, extractAdminErrorMessage } from '@/lib/admin-api';

interface InventoryRow {
  id: string;
  variantId: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityDamaged: number;
  availableQuantity: number;
  lowStockThreshold: number;
  warehouseLocation: string;
  variant: {
    sku: string;
    title: string;
    product: { name: string; category: { name: string } };
  };
}

interface MovementRow {
  id: string;
  type: string;
  quantityDelta: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
  variant: { sku: string; product: { name: string } };
}

interface SupplierRow {
  id: string;
  name: string;
  code: string;
  contactName: string;
  phone: string;
  email: string;
  gstin?: string | null;
  address: string;
  paymentTerms?: string | null;
  leadTimeDays?: number | null;
}

interface PurchaseOrderRow {
  id: string;
  poNumber: string;
  status: string;
  totalPaise: number;
  supplier: { name: string };
  items: Array<{ id: string; quantityOrdered: number; variant: { sku: string } }>;
}

export default function AdminInventoryPage() {
  const qc = useQueryClient();
  const { showToast } = useAdminFeedback();
  const [tab, setTab] = useState<'stock' | 'movements' | 'suppliers'>('stock');
  const [alertFilter, setAlertFilter] = useState<'' | 'low' | 'out'>('');
  const [adjustVariantId, setAdjustVariantId] = useState('');
  const [adjustType, setAdjustType] = useState<
    'STOCK_IN' | 'STOCK_OUT' | 'ADJUSTMENT' | 'DAMAGED' | 'RETURNED'
  >('STOCK_IN');
  const [adjustQty, setAdjustQty] = useState('10');
  const [adjustReason, setAdjustReason] = useState('Warehouse restock');

  // New PO state
  const [poSupplierId, setPoSupplierId] = useState('');
  const [poVariantId, setPoVariantId] = useState('');
  const [poQty, setPoQty] = useState('15');
  const [poCostInr, setPoCostInr] = useState('2500');

  // Supplier modal state
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplierId, setEditingSupplierId] = useState<string | null>(null);
  const [supName, setSupName] = useState('');
  const [supCode, setSupCode] = useState('');
  const [supContact, setSupContact] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supGstin, setSupGstin] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supTerms, setSupTerms] = useState('Net 30');
  const [supLeadDays, setSupLeadDays] = useState('7');

  const {
    data: invRes,
    isLoading,
    isError,
    refetch,
  } = useQuery<{ items: InventoryRow[] }>({
    queryKey: ['admin-inventory', alertFilter],
    queryFn: async () => {
      const qs = alertFilter ? `?alert=${alertFilter}` : '';
      return (await adminApi.get(`/admin/inventory${qs}`)).data;
    },
  });

  const { data: movementsRes } = useQuery<{ items: MovementRow[] }>({
    queryKey: ['admin-movements'],
    queryFn: async () => (await adminApi.get('/admin/inventory/movements')).data,
  });

  const { data: suppliers } = useQuery<SupplierRow[]>({
    queryKey: ['admin-suppliers'],
    queryFn: async () => (await adminApi.get('/admin/suppliers')).data,
  });

  const { data: purchaseOrders } = useQuery<PurchaseOrderRow[]>({
    queryKey: ['admin-pos'],
    queryFn: async () => (await adminApi.get('/admin/suppliers/purchase-orders')).data,
  });

  async function submitAdjustment(e: React.FormEvent) {
    e.preventDefault();
    const targetVariant = adjustVariantId || invRes?.items[0]?.variantId;
    if (!targetVariant) return;
    try {
      await adminApi.post('/admin/inventory/adjust', {
        variantId: targetVariant,
        type: adjustType,
        quantity: Number(adjustQty),
        reason: adjustReason,
      });
      await qc.invalidateQueries({ queryKey: ['admin-inventory'] });
      await qc.invalidateQueries({ queryKey: ['admin-movements'] });
      showToast('Stock movement recorded in audit ledger');
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to record stock movement'), 'error');
    }
  }

  async function createPo(e: React.FormEvent) {
    e.preventDefault();
    const sId = poSupplierId || suppliers?.[0]?.id;
    const vId = poVariantId || invRes?.items[0]?.variantId;
    if (!sId || !vId) return;
    try {
      await adminApi.post('/admin/suppliers/purchase-orders', {
        supplierId: sId,
        items: [
          {
            variantId: vId,
            quantityOrdered: Number(poQty),
            unitCostPaise: inrToPaise(Number(poCostInr)),
          },
        ],
      });
      await qc.invalidateQueries({ queryKey: ['admin-pos'] });
      showToast('Purchase order created');
    } catch (err) {
      showToast(extractAdminErrorMessage(err, 'Failed to create purchase order'), 'error');
    }
  }

  function openSupplierModal(s?: SupplierRow) {
    if (s) {
      setEditingSupplierId(s.id);
      setSupName(s.name);
      setSupCode(s.code);
      setSupContact(s.contactName);
      setSupEmail(s.email);
      setSupPhone(s.phone);
      setSupGstin(s.gstin ?? '');
      setSupAddress(s.address);
      setSupTerms(s.paymentTerms ?? 'Net 30');
      setSupLeadDays(String(s.leadTimeDays ?? 7));
    } else {
      setEditingSupplierId(null);
      setSupName('');
      setSupCode('');
      setSupContact('');
      setSupEmail('');
      setSupPhone('');
      setSupGstin('');
      setSupAddress('');
      setSupTerms('Net 30');
      setSupLeadDays('7');
    }
    setSupplierModalOpen(true);
  }

  async function saveSupplier(e: React.FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        name: supName,
        code: supCode.toUpperCase(),
        contactName: supContact,
        email: supEmail,
        phone: supPhone,
        gstin: supGstin || undefined,
        address: supAddress,
        paymentTerms: supTerms || undefined,
        leadTimeDays: Number(supLeadDays || 7),
      };
      if (editingSupplierId) {
        await adminApi.patch(`/admin/suppliers/${editingSupplierId}`, payload);
        showToast('Supplier updated');
      } else {
        await adminApi.post('/admin/suppliers', payload);
        showToast('Supplier created');
      }
      setSupplierModalOpen(false);
      await qc.invalidateQueries({ queryKey: ['admin-suppliers'] });
    } catch {
      showToast('Failed to save supplier (check unique code/inputs)', 'error');
    }
  }

  return (
    <AdminShell
      title="Inventory, Stock Ledger & Suppliers"
      subtitle="Real-time stock adjustments, reservations, low/out-of-stock alerts, suppliers, and purchase orders"
      actions={
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'stock', label: 'Stock Levels' },
              { id: 'movements', label: 'Movement Ledger' },
              { id: 'suppliers', label: 'Suppliers & POs' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-4 py-2 text-xs font-bold cursor-pointer ${
                tab === t.id ? 'bg-[#142E24] text-white' : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'stock' ? (
        <div className="space-y-6">
          <form
            onSubmit={submitAdjustment}
            className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-6"
          >
            <select
              value={adjustVariantId || invRes?.items[0]?.variantId || ''}
              onChange={(e) => setAdjustVariantId(e.target.value)}
              className="h-10 w-full min-w-0 rounded-xl border border-[#D4D0C7] px-3 text-xs sm:col-span-2"
            >
              {(invRes?.items ?? []).map((row) => (
                <option key={row.variantId} value={row.variantId}>
                  {row.variant.sku} — {row.variant.product.name} ({row.availableQuantity} avail)
                </option>
              ))}
            </select>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs font-bold"
            >
              <option value="STOCK_IN">Stock In (+)</option>
              <option value="STOCK_OUT">Stock Out (-)</option>
              <option value="ADJUSTMENT">Adjustment (+/- signed)</option>
              <option value="DAMAGED">Damaged (-)</option>
              <option value="RETURNED">Returned Restock (+)</option>
            </select>
            <input
              type="number"
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              placeholder={adjustType === 'ADJUSTMENT' ? 'Delta (+/- qty)' : 'Qty'}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <input
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="Audit Reason"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <button type="submit" className="h-10 rounded-full bg-[#142E24] text-xs font-bold text-white cursor-pointer">
              Record Movement
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {[
              { id: '', label: 'All SKUs' },
              { id: 'low', label: 'Low Stock Alerts' },
              { id: 'out', label: 'Out of Stock' },
            ].map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                onClick={() => setAlertFilter(f.id as typeof alertFilter)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  alertFilter === f.id
                    ? 'bg-[#E85D2A] text-white'
                    : 'border border-[#D4D0C7] bg-white text-[#111815]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
                <tr>
                  <th className="p-3.5">SKU / Product</th>
                  <th className="p-3.5">Warehouse</th>
                  <th className="p-3.5 text-right">On Hand</th>
                  <th className="p-3.5 text-right">Reserved</th>
                  <th className="p-3.5 text-right">Damaged</th>
                  <th className="p-3.5 text-right">Available</th>
                  <th className="p-3.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {isLoading ? <TableSkeletonRows cols={7} rows={5} /> : null}
                {isError ? (
                  <TableErrorRow cols={7} message="Could not load inventory rows." onRetry={() => refetch()} />
                ) : null}
                {!isLoading && !isError && (invRes?.items ?? []).length === 0 ? (
                  <TableEmptyRow cols={7} message="No SKUs match the selected stock filter." />
                ) : null}
                {(invRes?.items ?? []).map((r) => (
                  <tr key={r.id}>
                    <td className="p-3.5">
                      <p className="font-mono font-bold text-[#142E24]">{r.variant.sku}</p>
                      <p className="text-[#454D49]">
                        {r.variant.product.name} · {r.variant.title}
                      </p>
                    </td>
                    <td className="p-3.5 text-[#646C68]">{r.warehouseLocation}</td>
                    <td className="p-3.5 text-right font-mono font-bold">{r.quantityOnHand}</td>
                    <td className="p-3.5 text-right font-mono text-[#646C68]">{r.quantityReserved}</td>
                    <td className="p-3.5 text-right font-mono text-red-600">{r.quantityDamaged}</td>
                    <td className="p-3.5 text-right font-mono font-extrabold text-[#142E24]">
                      {r.availableQuantity}
                    </td>
                    <td className="p-3.5 text-right">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          r.availableQuantity <= 0
                            ? 'bg-red-100 text-red-700'
                            : r.availableQuantity <= r.lowStockThreshold
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.availableQuantity <= 0
                          ? 'OUT OF STOCK'
                          : r.availableQuantity <= r.lowStockThreshold
                            ? 'LOW STOCK'
                            : 'HEALTHY'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'movements' ? (
        <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">SKU / Product</th>
                <th className="p-3.5">Movement</th>
                <th className="p-3.5 text-right">Delta</th>
                <th className="p-3.5 text-right">Balance</th>
                <th className="p-3.5">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {(movementsRes?.items ?? []).map((m) => (
                <tr key={m.id}>
                  <td className="p-3.5 font-mono text-[11px] text-[#646C68]">
                    {new Date(m.createdAt).toLocaleString('en-IN')}
                  </td>
                  <td className="p-3.5">
                    <p className="font-bold">{m.variant.sku}</p>
                    <p className="text-[#646C68]">{m.variant.product.name}</p>
                  </td>
                  <td className="p-3.5 font-bold">{m.type}</td>
                  <td
                    className={`p-3.5 text-right font-mono font-bold ${
                      m.quantityDelta >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </td>
                  <td className="p-3.5 text-right font-mono">{m.balanceAfter}</td>
                  <td className="p-3.5 text-[#646C68]">{m.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'suppliers' ? (
        <div className="space-y-6">
          <form onSubmit={createPo} className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-6">
            <h2 className="sm:col-span-6 text-sm font-extrabold">Create Purchase Order</h2>
            <select
              value={poSupplierId || suppliers?.[0]?.id || ''}
              onChange={(e) => setPoSupplierId(e.target.value)}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              {(suppliers ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={poVariantId || invRes?.items[0]?.variantId || ''}
              onChange={(e) => setPoVariantId(e.target.value)}
              className="h-10 w-full min-w-0 rounded-xl border border-[#D4D0C7] px-3 text-xs sm:col-span-2"
            >
              {(invRes?.items ?? []).map((r) => (
                <option key={r.variantId} value={r.variantId}>
                  {r.variant.sku} — {r.variant.product.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={poQty}
              onChange={(e) => setPoQty(e.target.value)}
              placeholder="Order Qty"
              aria-label="Purchase Order Quantity"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <input
              type="number"
              min={0}
              value={poCostInr}
              onChange={(e) => setPoCostInr(e.target.value)}
              placeholder="Unit Cost (₹)"
              aria-label="Unit Cost INR"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <button type="submit" className="h-10 rounded-full bg-[#142E24] text-xs font-bold text-white cursor-pointer">
              Issue PO
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold">Registered Suppliers</h2>
                <button
                  type="button"
                  onClick={() => openSupplierModal()}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E85D2A] px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3 w-3" /> Add Supplier
                </button>
              </div>
              <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
                {(suppliers ?? []).map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-bold text-[#111815]">{s.name} ({s.code})</p>
                      <p className="text-[#646C68]">
                        {s.contactName} · {s.phone} · {s.email}
                      </p>
                      <p className="text-[11px] text-[#646C68]">
                        {s.address} {s.gstin ? `· GSTIN: ${s.gstin}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openSupplierModal(s)}
                      className="rounded-full border border-[#D4D0C7] p-1.5 text-[#646C68] hover:text-[#142E24] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
              <h2 className="text-sm font-extrabold">Purchase Orders</h2>
              <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
                {(purchaseOrders ?? []).map((po) => (
                  <div key={po.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="font-mono font-bold text-[#142E24]">{po.poNumber}</p>
                      <p className="text-[#646C68]">
                        {po.supplier.name} · {formatInr(po.totalPaise)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#EFECE6] px-2.5 py-0.5 text-[10px] font-bold">
                        {po.status}
                      </span>
                      {po.status !== 'RECEIVED' ? (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminApi.post(`/admin/suppliers/purchase-orders/${po.id}/receive`);
                              await qc.invalidateQueries({ queryKey: ['admin-pos'] });
                              await qc.invalidateQueries({ queryKey: ['admin-inventory'] });
                              await qc.invalidateQueries({ queryKey: ['admin-movements'] });
                              showToast(`Stock received for ${po.poNumber}`);
                            } catch (err) {
                              showToast(extractAdminErrorMessage(err, 'Failed to receive PO stock'), 'error');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Receive Stock
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {supplierModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveSupplier} className="w-full max-w-lg rounded-3xl bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                {editingSupplierId ? 'Edit Supplier' : 'Add Supplier'}
              </h2>
              <button type="button" onClick={() => setSupplierModalOpen(false)} className="cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <input required value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Supplier Name" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={supCode} onChange={(e) => setSupCode(e.target.value.toUpperCase())} placeholder="Unique Code (e.g. SUP-SG)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase" />
              <input required value={supContact} onChange={(e) => setSupContact(e.target.value)} placeholder="Contact Person" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required type="email" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} placeholder="Email" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="Phone" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={supGstin} onChange={(e) => setSupGstin(e.target.value)} placeholder="GSTIN (optional)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input required value={supAddress} onChange={(e) => setSupAddress(e.target.value)} placeholder="Full Address" className="sm:col-span-2 h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input value={supTerms} onChange={(e) => setSupTerms(e.target.value)} placeholder="Payment Terms (e.g. Net 30)" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
              <input type="number" value={supLeadDays} onChange={(e) => setSupLeadDays(e.target.value)} placeholder="Lead Time Days" className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSupplierModalOpen(false)} className="rounded-full border border-[#D4D0C7] px-4 py-2 text-xs font-bold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="rounded-full bg-[#142E24] px-5 py-2 text-xs font-bold text-white cursor-pointer">
                {editingSupplierId ? 'Update Supplier' : 'Create Supplier'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminShell>
  );
}
