'use client';

import { useEffect, useState } from 'react';
import { formatInr } from '@sm-sports/shared';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';

interface RefundRecord {
  id: string;
  razorpayRefundId?: string | null;
  amountPaise: number;
  reason: string;
  status: string;
  createdAt: string;
  order: { orderNumber: string };
}

export default function RefundsPage() {
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);

  useEffect(() => {
    api.get<RefundRecord[]>('/refunds/my').then((r) => setRefunds(r.data)).catch(() => {});
  }, []);

  return (
    <AccountShell title="Refunds">
      {refunds.length === 0 ? (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#646C68]">
          No refunds recorded on your account.
        </div>
      ) : (
        <div className="space-y-3">
          {refunds.map((rf) => (
            <div key={rf.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-5 text-xs">
              <div>
                <p className="font-mono font-bold text-[#111815]">
                  Order {rf.order.orderNumber} {rf.razorpayRefundId ? `(${rf.razorpayRefundId})` : ''}
                </p>
                <p className="mt-1 text-[#646C68]">{rf.reason}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-emerald-100 px-3 py-1 font-bold text-emerald-800">{rf.status}</span>
                <span className="font-mono text-sm font-extrabold text-[#142E24]">
                  {formatInr(rf.amountPaise)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
}
