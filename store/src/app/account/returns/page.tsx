'use client';

import { useEffect, useState } from 'react';
import { formatInr } from '@sm-sports/shared';
import { AccountShell } from '@/components/account-shell';
import { api } from '@/lib/api';

interface ReturnRecord {
  id: string;
  returnNumber: string;
  reason: string;
  status: string;
  refundAmountPaise: number;
  createdAt: string;
  order: { orderNumber: string };
}

export default function ReturnsPage() {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [orders, setOrders] = useState<Array<{ id: string; orderNumber: string; status: string; items: Array<{ id: string; productName: string; quantity: number }> }>>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [reason, setReason] = useState('Size / Fit Issue');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState('');

  function load() {
    api.get<ReturnRecord[]>('/returns/my').then((r) => setReturns(r.data)).catch(() => {});
    api.get('/orders/my').then((r) => {
      const delivered = (r.data as typeof orders).filter((o) => o.status === 'DELIVERED');
      setOrders(delivered);
      if (delivered[0]) {
        setSelectedOrderId(delivered[0].id);
        if (delivered[0].items[0]) setSelectedItemId(delivered[0].items[0].id);
      }
    }).catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  async function submitReturn(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    if (!selectedOrderId || !selectedItemId) return;
    try {
      await api.post('/returns', {
        orderId: selectedOrderId,
        reason,
        description,
        items: [{ orderItemId: selectedItemId, quantity: 1, condition: 'TRIED_ON' }],
      });
      setDescription('');
      setMsg('Return request submitted.');
      load();
    } catch {
      setMsg('Could not submit return request.');
    }
  }

  const currentOrder = orders.find((o) => o.id === selectedOrderId);

  return (
    <AccountShell title="Returns">
      {orders.length > 0 ? (
        <form onSubmit={submitReturn} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-6">
          <h2 className="text-sm font-extrabold">Request a Return</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={selectedOrderId}
              onChange={(e) => {
                setSelectedOrderId(e.target.value);
                const found = orders.find((o) => o.id === e.target.value);
                if (found?.items[0]) setSelectedItemId(found.items[0].id);
              }}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber}</option>
              ))}
            </select>
            <select
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              {(currentOrder?.items ?? []).map((i) => (
                <option key={i.id} value={i.id}>{i.productName}</option>
              ))}
            </select>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
          </div>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe why you are returning this gear (min 10 chars)"
            className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs"
          />
          <button type="submit" className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer">
            Submit Return Request
          </button>
          {msg ? <p className="text-xs font-semibold text-[#142E24]">{msg}</p> : null}
        </form>
      ) : null}

      <div className="space-y-3">
        {returns.length === 0 ? (
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-8 text-center text-sm text-[#646C68]">
            No return requests found.
          </div>
        ) : (
          returns.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2DFD7] bg-white p-5 text-xs">
              <div>
                <p className="font-mono font-extrabold text-[#142E24]">{r.returnNumber}</p>
                <p className="mt-1 text-[#646C68]">Order {r.order.orderNumber} · {r.reason}</p>
              </div>
              <div className="flex items-center gap-4">
                <span className="rounded-full bg-[#EFECE6] px-3 py-1 font-bold text-[#142E24]">{r.status}</span>
                <span className="font-mono font-bold">{formatInr(r.refundAmountPaise)}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </AccountShell>
  );
}
