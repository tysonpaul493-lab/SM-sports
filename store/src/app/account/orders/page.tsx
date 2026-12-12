'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatInr } from '@sm-sports/shared';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';

interface OrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  totalPaise: number;
  createdAt: string;
  items: Array<{ id: string; productName: string; quantity: number }>;
}

export default function OrdersListPage() {
  const [orders, setOrders] = useState<OrderSummary[]>([]);

  useEffect(() => {
    api.get<OrderSummary[]>('/orders/my').then((res) => setOrders(res.data)).catch(() => {});
  }, []);

  return (
    <AccountShell title="My Orders">
      <div className="space-y-4">
        {orders.length === 0 ? (
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#646C68]">
            You haven&apos;t placed any orders yet.
          </div>
        ) : (
          orders.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-5"
            >
              <div>
                <p className="font-mono text-sm font-extrabold text-[#142E24]">
                  {o.orderNumber}
                </p>
                <p className="mt-1 text-xs text-[#646C68]">
                  {new Date(o.createdAt).toLocaleDateString('en-IN')} · {o.items.length} item(s) · Payment: {o.paymentStatus}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className="rounded-full bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#142E24]">
                  {o.status}
                </span>
                <span className="font-mono text-sm font-extrabold text-[#111815]">
                  {formatInr(o.totalPaise)}
                </span>
                <Link
                  href={`/orders/${o.orderNumber}`}
                  className="rounded-full bg-[#142E24] px-4 py-2 text-xs font-bold text-white"
                >
                  Track &amp; Invoice
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
