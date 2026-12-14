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
  adminNotes?: string | null;
  createdAt: string;
  order: { orderNumber: string };
}

interface DeliveredOrderItem {
  id: string;
  productName: string;
  variantTitle: string;
  quantity: number;
}

interface DeliveredOrder {
  id: string;
  orderNumber: string;
  status: string;
  items: DeliveredOrderItem[];
}

export default function ReturnsPage() {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [orders, setOrders] = useState<DeliveredOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [condition, setCondition] = useState<'UNOPENED' | 'TRIED_ON' | 'DEFECTIVE' | 'DAMAGED'>('TRIED_ON');
  const [reason, setReason] = useState('Size / Fit Issue');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  function load() {
    api.get<ReturnRecord[]>('/returns/my').then((r) => setReturns(r.data)).catch(() => {});
    api
      .get<DeliveredOrder[]>('/orders/my')
      .then((r) => {
        const delivered = r.data.filter((o) => o.status === 'DELIVERED');
        setOrders(delivered);
        if (delivered[0]) {
          setSelectedOrderId(delivered[0].id);
          if (delivered[0].items[0]) {
            setSelectedItemId(delivered[0].items[0].id);
            setQuantity(1);
          }
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    load();
  }, []);

  const currentOrder = orders.find((o) => o.id === selectedOrderId);
  const currentItem = currentOrder?.items.find((i) => i.id === selectedItemId);

  async function submitReturn(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    setErrorMsg('');
    if (!selectedOrderId || !selectedItemId) return;
    try {
      await api.post('/returns', {
        orderId: selectedOrderId,
        reason,
        description,
        items: [{ orderItemId: selectedItemId, quantity, condition }],
      });
      setDescription('');
      setQuantity(1);
      setMsg('Return request submitted.');
      load();
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          'Could not submit return request.',
      );
    }
  }

  return (
    <AccountShell title="Returns & Refund Tracking">
      {orders.length > 0 ? (
        <form onSubmit={submitReturn} className="space-y-3 rounded-2xl border border-[#E2DFD7] bg-white p-6">
          <h2 className="text-sm font-extrabold">Request a Return</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select
              value={selectedOrderId}
              onChange={(e) => {
                setSelectedOrderId(e.target.value);
                const found = orders.find((o) => o.id === e.target.value);
                if (found?.items[0]) {
                  setSelectedItemId(found.items[0].id);
                  setQuantity(1);
                }
              }}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber}</option>
              ))}
            </select>
            <select
              value={selectedItemId}
              onChange={(e) => {
                setSelectedItemId(e.target.value);
                setQuantity(1);
              }}
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              {(currentOrder?.items ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.productName} (Qty {i.quantity})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={currentItem?.quantity ?? 1}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
              aria-label="Return quantity"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            />
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as typeof condition)}
              aria-label="Item condition"
              className="h-10 rounded-xl border border-[#D4D0C7] px-3 text-xs"
            >
              <option value="TRIED_ON">Tried On</option>
              <option value="UNOPENED">Unopened Packaging</option>
              <option value="DEFECTIVE">Manufacturing Defect</option>
              <option value="DAMAGED">Damaged in Transit</option>
            </select>
          </div>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Return reason"
            className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs"
          />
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
          {msg ? <p className="text-xs font-semibold text-emerald-700">{msg}</p> : null}
          {errorMsg ? <p className="text-xs font-semibold text-red-600">{errorMsg}</p> : null}
        </form>
      ) : null}

      <div className="mt-6 space-y-3">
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
                {r.adminNotes ? (
                  <p className="mt-1 text-[11px] font-medium text-[#454D49]">Note: {r.adminNotes}</p>
                ) : null}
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
