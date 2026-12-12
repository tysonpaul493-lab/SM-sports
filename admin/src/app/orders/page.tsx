'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Search, Truck } from 'lucide-react';
import { formatInr, ORDER_STATUS_TRANSITIONS } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  invoiceNumber?: string | null;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  totalPaise: number;
  createdAt: string;
  user: { email: string; firstName: string; lastName: string };
  shipment?: { awbCode?: string | null; courierName?: string | null } | null;
  payments: Array<{ id: string; razorpayPaymentId?: string | null; status: string }>;
}

interface ReturnRow {
  id: string;
  returnNumber: string;
  reason: string;
  status: string;
  refundAmountPaise: number;
  order: { id: string; orderNumber: string };
  user: { email: string; firstName: string; lastName: string };
}

export default function AdminOrdersPage() {
  const qc = useQueryClient();
  const { showToast, confirmAction } = useAdminFeedback();
  const [tab, setTab] = useState<'orders' | 'returns' | 'refunds'>('orders');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [trackingOrder, setTrackingOrder] = useState<string | null>(null);
  const [awbCode, setAwbCode] = useState('');
  const [courierName, setCourierName] = useState('BlueDart Express');

  const {
    data: ordersRes,
    isLoading,
    isError,
    refetch,
  } = useQuery<{ items: AdminOrderRow[] }>({
    queryKey: ['admin-orders', search, statusFilter],
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      return (await adminApi.get(`/admin/orders?${qs.toString()}`)).data;
    },
  });

  const { data: returnsList } = useQuery<ReturnRow[]>({
    queryKey: ['admin-returns'],
    queryFn: async () => (await adminApi.get('/admin/returns')).data,
  });

  const { data: refundsList } = useQuery<
    Array<{
      id: string;
      razorpayRefundId?: string | null;
      amountPaise: number;
      reason: string;
      status: string;
      order: { orderNumber: string };
    }>
  >({
    queryKey: ['admin-refunds'],
    queryFn: async () => (await adminApi.get('/admin/refunds')).data,
  });

  async function updateStatus(orderId: string, status: string) {
    try {
      await adminApi.patch(`/admin/orders/${orderId}/status`, { status });
      await qc.invalidateQueries({ queryKey: ['admin-orders'] });
      showToast(`Order moved to ${status}`);
    } catch {
      showToast('Failed to update order status', 'error');
    }
  }

  async function saveTracking(e: React.FormEvent) {
    e.preventDefault();
    if (!trackingOrder) return;
    try {
      await adminApi.patch(`/admin/orders/${trackingOrder}/tracking`, {
        awbCode,
        courierName,
      });
      setTrackingOrder(null);
      setAwbCode('');
      await qc.invalidateQueries({ queryKey: ['admin-orders'] });
      showToast('Tracking AWB assigned');
    } catch {
      showToast('Failed to assign tracking AWB', 'error');
    }
  }

  async function downloadInvoice(orderNumber: string) {
    try {
      const res = await adminApi.get(`/orders/${orderNumber}/invoice`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${orderNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Invoice downloaded for ${orderNumber}`, 'info');
    } catch {
      showToast('Unable to generate GST invoice (verify store settings)', 'error');
    }
  }

  async function issueRefund(orderId: string, amountPaise: number, returnRequestId?: string) {
    try {
      await adminApi.post('/admin/refunds', {
        orderId,
        amountPaise,
        reason: returnRequestId ? 'Approved return refund' : 'Admin order refund',
        returnRequestId,
      });
      await qc.invalidateQueries({ queryKey: ['admin-orders'] });
      await qc.invalidateQueries({ queryKey: ['admin-returns'] });
      await qc.invalidateQueries({ queryKey: ['admin-refunds'] });
      showToast('Refund initiated cleanly');
    } catch {
      showToast('Failed to process refund', 'error');
    }
  }

  return (
    <AdminShell
      title="Orders, Shipments, Returns & Refunds"
      subtitle="Fulfillment state transitions, AWB tracking, GST PDF invoices, and Razorpay refunds"
      actions={
        <div className="flex gap-1.5">
          {(['orders', 'returns', 'refunds'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-full px-4 py-2 text-xs font-bold capitalize cursor-pointer ${
                tab === t ? 'bg-[#142E24] text-white' : 'bg-[#EFECE6] text-[#111815]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-60">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646C68]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search order #, invoice #, or customer email..."
                className="h-10 w-full rounded-full border border-[#D4D0C7] bg-white pl-10 pr-4 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-full border border-[#D4D0C7] bg-white px-4 text-xs font-bold"
            >
              <option value="">All Statuses</option>
              {['PENDING', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'].map(
                (s) => (
                  <option key={s} value={s}>{s}</option>
                ),
              )}
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
                <tr>
                  <th className="p-3.5">Order / Date</th>
                  <th className="p-3.5">Customer</th>
                  <th className="p-3.5">Payment</th>
                  <th className="p-3.5">Total</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Tracking</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {isLoading ? <TableSkeletonRows cols={7} rows={5} /> : null}
                {isError ? (
                  <TableErrorRow
                    cols={7}
                    message="Could not fetch orders from the backend API."
                    onRetry={() => refetch()}
                  />
                ) : null}
                {!isLoading && !isError && (ordersRes?.items ?? []).length === 0 ? (
                  <TableEmptyRow cols={7} message="No orders match the current filters." />
                ) : null}
                {(ordersRes?.items ?? []).map((o) => {
                  const nextStates = ORDER_STATUS_TRANSITIONS[o.status] ?? [];
                  return (
                    <tr key={o.id}>
                      <td className="p-3.5">
                        <p className="font-mono font-bold text-[#142E24]">{o.orderNumber}</p>
                        <p className="text-[11px] text-[#646C68]">
                          {new Date(o.createdAt).toLocaleDateString('en-IN')}
                        </p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-bold">{o.user.firstName} {o.user.lastName}</p>
                        <p className="text-[#646C68]">{o.user.email}</p>
                      </td>
                      <td className="p-3.5">
                        <span className="rounded-full bg-[#EFECE6] px-2.5 py-0.5 text-[10px] font-bold">
                          {o.paymentStatus}
                        </span>
                        <p className="mt-1 text-[10px] text-[#646C68]">{o.paymentMethod}</p>
                      </td>
                      <td className="p-3.5 font-mono font-bold">{formatInr(o.totalPaise)}</td>
                      <td className="p-3.5">
                        <select
                          value={o.status}
                          onChange={(e) => updateStatus(o.id, e.target.value)}
                          className="h-8 rounded-lg border border-[#D4D0C7] bg-white px-2 text-[11px] font-bold"
                        >
                          <option value={o.status}>{o.status}</option>
                          {nextStates.map((st) => (
                            <option key={st} value={st}>→ {st}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3.5">
                        {o.shipment?.awbCode ? (
                          <span className="font-mono text-[11px] text-[#142E24]">
                            {o.shipment.awbCode}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTrackingOrder(o.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E85D2A] cursor-pointer"
                          >
                            <Truck className="h-3 w-3" /> Assign AWB
                          </button>
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadInvoice(o.orderNumber)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D4D0C7] px-3 py-1 font-bold cursor-pointer"
                          >
                            <Download className="h-3 w-3" /> Invoice
                          </button>
                          {o.paymentStatus === 'PAID' ? (
                            <button
                              type="button"
                              onClick={() =>
                                confirmAction({
                                  title: `Refund ${o.orderNumber}?`,
                                  message: `Initiate full refund of ${formatInr(o.totalPaise)} for ${o.user.firstName} ${o.user.lastName}?`,
                                  confirmText: 'Issue Refund',
                                  destructive: true,
                                  onConfirm: () => issueRefund(o.id, o.totalPaise),
                                })
                              }
                              className="rounded-full bg-red-600 px-3 py-1 font-bold text-white cursor-pointer"
                            >
                              Refund
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'returns' ? (
        <div className="space-y-3">
          {(returnsList ?? []).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-5 text-xs">
              <div>
                <p className="font-mono font-bold text-[#142E24]">
                  {r.returnNumber} · Order {r.order.orderNumber}
                </p>
                <p className="mt-1 text-[#646C68]">
                  {r.user.firstName} {r.user.lastName} ({r.user.email}) · {r.reason}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono font-bold">{formatInr(r.refundAmountPaise)}</span>
                <span className="rounded-full bg-[#EFECE6] px-3 py-1 font-bold">{r.status}</span>
                {r.status === 'REQUESTED' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.patch(`/admin/returns/${r.id}`, { status: 'APPROVED' });
                      await qc.invalidateQueries({ queryKey: ['admin-returns'] });
                    }}
                    className="rounded-full bg-[#142E24] px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Approve
                  </button>
                ) : null}
                {r.status === 'APPROVED' || r.status === 'PICKUP_SCHEDULED' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await adminApi.patch(`/admin/returns/${r.id}`, {
                        status: 'RECEIVED',
                        restockItems: true,
                      });
                      await qc.invalidateQueries({ queryKey: ['admin-returns'] });
                    }}
                    className="rounded-full bg-emerald-700 px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Mark Received &amp; Restock
                  </button>
                ) : null}
                {r.status === 'RECEIVED' ? (
                  <button
                    type="button"
                    onClick={() => issueRefund(r.order.id, r.refundAmountPaise, r.id)}
                    className="rounded-full bg-[#E85D2A] px-3 py-1.5 font-bold text-white cursor-pointer"
                  >
                    Issue Razorpay Refund
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {tab === 'refunds' ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white divide-y divide-[#EFECE6] text-xs">
          {(refundsList ?? []).map((rf) => (
            <div key={rf.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-mono font-bold text-[#142E24]">
                  {rf.order.orderNumber} · {rf.razorpayRefundId ?? 'Pending ID'}
                </p>
                <p className="text-[#646C68]">{rf.reason}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                  {rf.status}
                </span>
                <span className="font-mono font-extrabold">{formatInr(rf.amountPaise)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {trackingOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveTracking} className="w-full max-w-md rounded-3xl bg-white p-6 space-y-4">
            <h2 className="text-base font-extrabold">Assign Shipment Tracking</h2>
            <input
              required
              value={courierName}
              onChange={(e) => setCourierName(e.target.value)}
              placeholder="Courier Name"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <input
              required
              value={awbCode}
              onChange={(e) => setAwbCode(e.target.value)}
              placeholder="AWB Tracking Number"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="rounded-full border border-[#D4D0C7] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#142E24] px-5 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Save Tracking
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminShell>
  );
}
