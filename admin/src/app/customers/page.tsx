'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { formatInr } from '@sm-sports/shared';
import {
  TableEmptyRow,
  TableErrorRow,
  TableSkeletonRows,
  useAdminFeedback,
} from '@/components/admin-feedback';
import { AdminShell } from '@/components/admin-shell';
import { adminApi } from '@/lib/admin-api';

interface CustomerRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  isActive: boolean;
  createdAt: string;
  orderCount: number;
  returnsCount: number;
  supportTicketsCount: number;
  totalSpentPaise: number;
  lastPurchaseAt?: string | null;
}

interface CustomerDetail {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  totalSpentPaise: number;
  totalRefundedPaise: number;
  addresses: Array<{ id: string; label: string; line1: string; city: string; postalCode: string }>;
  orders: Array<{ id: string; orderNumber: string; status: string; totalPaise: number; createdAt: string }>;
  returnRequests: Array<{ id: string; returnNumber: string; status: string; reason: string }>;
  supportTickets: Array<{ id: string; ticketNumber: string; subject: string; status: string }>;
}

export default function AdminCustomersPage() {
  const qc = useQueryClient();
  const { showToast, confirmAction } = useAdminFeedback();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const {
    data: customersRes,
    isLoading,
    isError,
    refetch,
  } = useQuery<{ items: CustomerRow[] }>({
    queryKey: ['admin-customers', search],
    queryFn: async () => {
      const qs = search ? `?search=${encodeURIComponent(search)}` : '';
      return (await adminApi.get(`/admin/customers${qs}`)).data;
    },
  });

  const { data: detail } = useQuery<CustomerDetail>({
    queryKey: ['admin-customer-detail', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => (await adminApi.get(`/admin/customers/${selectedId}`)).data,
  });

  return (
    <AdminShell
      title="Customers & Support Insights"
      subtitle="Spending, order history, addresses, returns, refunds, and support tickets"
    >
      <div className="mb-5 relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#646C68]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer by name, email, or phone..."
          className="h-10 w-full rounded-full border border-[#D4D0C7] bg-white pl-10 pr-4 text-xs"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E2DFD7] bg-white">
        <table className="w-full min-w-[840px] text-left text-xs">
          <thead className="border-b border-[#E2DFD7] bg-[#F7F6F2] text-[11px] uppercase text-[#646C68]">
            <tr>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">Registered</th>
              <th className="p-3.5 text-right">Orders</th>
              <th className="p-3.5 text-right">Total Spent</th>
              <th className="p-3.5">Last Purchase</th>
              <th className="p-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFECE6]">
            {isLoading ? <TableSkeletonRows cols={6} rows={5} /> : null}
            {isError ? (
              <TableErrorRow
                cols={6}
                message="Could not fetch customer records from the backend."
                onRetry={() => refetch()}
              />
            ) : null}
            {!isLoading && !isError && (customersRes?.items ?? []).length === 0 ? (
              <TableEmptyRow cols={6} message="No customers match the search query." />
            ) : null}
            {(customersRes?.items ?? []).map((c) => (
              <tr key={c.id}>
                <td className="p-3.5">
                  <p className="font-bold text-[#111815]">{c.firstName} {c.lastName}</p>
                  <p className="text-[#646C68]">{c.email} · {c.phone ?? 'No phone'}</p>
                </td>
                <td className="p-3.5 font-mono text-[11px]">
                  {new Date(c.createdAt).toLocaleDateString('en-IN')}
                </td>
                <td className="p-3.5 text-right font-mono font-bold">{c.orderCount}</td>
                <td className="p-3.5 text-right font-mono font-bold text-[#142E24]">
                  {formatInr(c.totalSpentPaise)}
                </td>
                <td className="p-3.5 font-mono text-[11px]">
                  {c.lastPurchaseAt
                    ? new Date(c.lastPurchaseAt).toLocaleDateString('en-IN')
                    : '—'}
                </td>
                <td className="p-3.5 text-right">
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className="rounded-full bg-[#142E24] px-3.5 py-1.5 font-bold text-white cursor-pointer"
                    >
                      360° View
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        confirmAction({
                          title: c.isActive
                            ? `Disable ${c.firstName} ${c.lastName}?`
                            : `Enable ${c.firstName} ${c.lastName}?`,
                          message: c.isActive
                            ? 'This customer will not be able to sign in or place orders until re-enabled.'
                            : 'Restore customer sign-in and checkout access.',
                          confirmText: c.isActive ? 'Disable Account' : 'Enable Account',
                          destructive: c.isActive,
                          onConfirm: async () => {
                            try {
                              await adminApi.patch(`/admin/customers/${c.id}/status`, {
                                isActive: !c.isActive,
                              });
                              await qc.invalidateQueries({ queryKey: ['admin-customers'] });
                              showToast(c.isActive ? 'Customer disabled' : 'Customer enabled');
                            } catch {
                              showToast('Failed to update customer status', 'error');
                            }
                          },
                        })
                      }
                      className="rounded-full border border-[#D4D0C7] px-3 py-1.5 font-bold cursor-pointer"
                    >
                      {c.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedId && detail ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-4">
              <div>
                <h2 className="text-lg font-extrabold">{detail.firstName} {detail.lastName}</h2>
                <p className="text-xs text-[#646C68]">{detail.email}</p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F7F6F2] p-3">
                <p className="text-[#646C68]">Lifetime Spend</p>
                <p className="font-mono text-base font-extrabold text-[#142E24]">
                  {formatInr(detail.totalSpentPaise)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F7F6F2] p-3">
                <p className="text-[#646C68]">Total Refunded</p>
                <p className="font-mono text-base font-extrabold text-red-600">
                  {formatInr(detail.totalRefundedPaise)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase text-[#646C68]">Purchase History</h3>
              <div className="mt-2 space-y-2 text-xs">
                {detail.orders.map((o) => (
                  <div key={o.id} className="flex justify-between rounded-xl border border-[#E2DFD7] p-3">
                    <span className="font-mono font-bold">{o.orderNumber}</span>
                    <span>{o.status}</span>
                    <span className="font-mono font-bold">{formatInr(o.totalPaise)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase text-[#646C68]">Saved Addresses</h3>
              <div className="mt-2 space-y-2 text-xs">
                {detail.addresses.map((a) => (
                  <div key={a.id} className="rounded-xl bg-[#F7F6F2] p-3">
                    <p className="font-bold">{a.label}</p>
                    <p className="text-[#646C68]">{a.line1}, {a.city} - {a.postalCode}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase text-[#646C68]">Returns &amp; Tickets</h3>
              <div className="mt-2 space-y-2 text-xs">
                {detail.returnRequests.map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#E2DFD7] p-3">
                    Return {r.returnNumber} · {r.status} ({r.reason})
                  </div>
                ))}
                {detail.supportTickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-[#E2DFD7] p-3">
                    Ticket {t.ticketNumber}: {t.subject} ({t.status})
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
