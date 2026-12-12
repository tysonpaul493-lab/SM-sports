'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { formatInr, inrToPaise } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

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
      showToast('Stock movement recorded');
    } catch {
      showToast('Failed to record stock movement', 'error');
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
    } catch {
      showToast('Failed to create purchase order', 'error');
    }
  }

  return (
    <AdminShell
      title="Inventory, Stock Ledger & Suppliers"
      subtitle="Real-time stock adjustments, reservations, low/out-of-stock alerts, and purchase orders"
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
            className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-5"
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
              <option value="ADJUSTMENT">Adjustment (+/-)</option>
              <option value="DAMAGED">Damaged (-)</option>
              <option value="RETURNED">Returned (+)</option>
            </select>
            <input
              type="number"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              placeholder="Qty"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <button
              type="submit"
              className="h-10 rounded-full bg-[#E85D2A] text-xs font-bold text-white cursor-pointer"
            >
              Record Movement
            </button>
            <input
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="Reason / batch note"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs sm:col-span-5"
            />
          </form>

          <div className="flex flex-wrap gap-2">
            {[
              { id: '' as const, label: 'All SKUs' },
              { id: 'low' as const, label: 'Low Stock Alerts' },
              { id: 'out' as const, label: 'Out of Stock' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAlertFilter(f.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold cursor-pointer ${
                  alertFilter === f.id
                    ? 'bg-[#142E24] text-white'
                    : 'border border-[#D4D0C7] bg-white text-[#111815]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
                <tr>
                  <th className="p-3.5">SKU</th>
                  <th className="p-3.5">Product / Variant</th>
                  <th className="p-3.5 text-right">On Hand</th>
                  <th className="p-3.5 text-right">Reserved</th>
                  <th className="p-3.5 text-right">Damaged</th>
                  <th className="p-3.5 text-right">Available</th>
                  <th className="p-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {isLoading ? <TableSkeletonRows cols={7} rows={5} /> : null}
                {isError ? (
                  <TableErrorRow
                    cols={7}
                    message="Could not load inventory ledger."
                    onRetry={() => refetch()}
                  />
                ) : null}
                {!isLoading && !isError && (invRes?.items ?? []).length === 0 ? (
                  <TableEmptyRow cols={7} message="No inventory SKUs match this alert filter." />
                ) : null}
                {(invRes?.items ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="p-3.5 font-mono font-bold">{row.variant.sku}</td>
                    <td className="p-3.5">
                      <p className="font-bold">{row.variant.product.name}</p>
                      <p className="text-[#646C68]">{row.variant.title}</p>
                    </td>
                    <td className="p-3.5 text-right font-mono">{row.quantityOnHand}</td>
                    <td className="p-3.5 text-right font-mono">{row.quantityReserved}</td>
                    <td className="p-3.5 text-right font-mono">{row.quantityDamaged}</td>
                    <td className="p-3.5 text-right font-mono font-extrabold">
                      {row.availableQuantity}
                    </td>
                    <td className="p-3.5">
                      {row.availableQuantity <= 0 ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-bold text-red-700">
                          OUT OF STOCK
                        </span>
                      ) : row.availableQuantity <= row.lowStockThreshold ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                          LOW STOCK
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          HEALTHY
                        </span>
                      )}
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
          <form onSubmit={createPo} className="grid gap-3 rounded-2xl border border-[#E2DFD7] bg-white p-5 sm:grid-cols-5">
            <h2 className="sm:col-span-5 text-sm font-extrabold">Create Purchase Order</h2>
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
              value={poQty}
              onChange={(e) => setPoQty(e.target.value)}
              placeholder="Order Qty"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <button type="submit" className="h-10 rounded-full bg-[#142E24] text-xs font-bold text-white cursor-pointer">
              Issue PO
            </button>
          </form>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
              <h2 className="text-sm font-extrabold">Registered Suppliers</h2>
              <div className="mt-3 divide-y divide-[#EFECE6] text-xs">
                {(suppliers ?? []).map((s) => (
                  <div key={s.id} className="py-3">
                    <p className="font-bold text-[#111815]">{s.name} ({s.code})</p>
                    <p className="text-[#646C68]">
                      {s.contactName} · {s.phone} · {s.email}
                    </p>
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
                            await adminApi.post(`/admin/suppliers/purchase-orders/${po.id}/receive`);
                            await qc.invalidateQueries({ queryKey: ['admin-pos'] });
                            await qc.invalidateQueries({ queryKey: ['admin-inventory'] });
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
    </AdminShell>
  );
}
