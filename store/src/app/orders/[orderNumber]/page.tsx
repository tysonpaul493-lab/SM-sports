'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Package,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatInr } from '@sm-sports/shared';
import { api, extractStoreErrorMessage } from '@/lib/api';

interface OrderDetail {
  id: string;
  orderNumber: string;
  invoiceNumber?: string | null;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
  createdAt: string;
  addressSnapshot: {
    recipientName: string;
    line1: string;
    city: string;
    state: string;
    postalCode: string;
    phone: string;
  };
  items: Array<{
    id: string;
    productName: string;
    variantTitle: string;
    sku: string;
    quantity: number;
    totalPaise: number;
    imageUrl?: string | null;
  }>;
  statusHistory: Array<{
    id: string;
    toStatus: string;
    note?: string | null;
    createdAt: string;
  }>;
  shipment?: {
    courierName?: string | null;
    awbCode?: string | null;
    trackingUrl?: string | null;
    status: string;
  } | null;
}

export default function OrderTrackingPage() {
  const params = useParams<{ orderNumber: string }>();
  const orderNumber = params.orderNumber;
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  async function loadOrder() {
    try {
      const { data } = await api.get<OrderDetail>(`/orders/my/${orderNumber}`);
      setOrder(data);
    } catch {
      setError('Could not load order details. Please sign in to the matching account.');
    }
  }

  useEffect(() => {
    void loadOrder();
  }, [orderNumber]);

  async function handleDownloadInvoice() {
    if (!order) return;
    setDownloading(true);
    try {
      const res = await api.get(`/orders/${order.orderNumber}/invoice`, {
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${order.invoiceNumber ?? order.orderNumber}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  async function handleCancelOrder() {
    if (!order) return;
    setError('');
    try {
      await api.post(`/orders/my/${order.id}/cancel`, {
        reason: 'Customer requested cancellation',
      });
      await loadOrder();
    } catch (err) {
      setError(extractStoreErrorMessage(err, 'Unable to cancel this order.'));
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-sm font-bold text-red-600">{error}</p>
        <Link
          href="/account/orders"
          className="mt-4 inline-block rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white"
        >
          Back to My Orders
        </Link>
      </div>
    );
  }

  if (!order) {
    return <div className="p-16 text-center text-sm text-[#646C68]">Loading order...</div>;
  }

  const canCancel = ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2DFD7] pb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
            Order Tracking &amp; Invoice
          </p>
          <h1 className="mt-1 font-mono text-2xl font-extrabold text-[#111815]">
            {order.orderNumber}
          </h1>
          <p className="mt-1 text-xs text-[#646C68]">
            Placed on {new Date(order.createdAt).toLocaleDateString('en-IN')} · Status:{' '}
            <strong className="text-[#142E24]">{order.status}</strong> · Payment:{' '}
            <strong>{order.paymentStatus}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadInvoice}
            className="inline-flex items-center gap-2 rounded-full bg-[#142E24] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-4 w-4" />
            {downloading ? 'Generating PDF...' : 'Download GST Invoice'}
          </button>
          {canCancel ? (
            <button
              type="button"
              onClick={handleCancelOrder}
              className="inline-flex items-center gap-2 rounded-full border border-red-300 bg-white px-5 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <XCircle className="h-4 w-4" /> Cancel Order
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {/* Timeline */}
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#111815]">
            <Package className="h-4 w-4 text-[#E85D2A]" /> Fulfillment Timeline
          </h2>
          <div className="mt-4 space-y-4">
            {order.statusHistory.map((h) => (
              <div key={h.id} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#142E24]" />
                <div>
                  <p className="text-xs font-bold text-[#111815]">{h.toStatus}</p>
                  {h.note ? <p className="text-xs text-[#646C68]">{h.note}</p> : null}
                  <p className="text-[10px] text-[#8A918D]">
                    {new Date(h.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Shipment & Address */}
        <div className="space-y-4 rounded-2xl border border-[#E2DFD7] bg-white p-6">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-[#111815]">
              <Truck className="h-4 w-4 text-[#E85D2A]" /> Shipment Details
            </h2>
            {order.shipment ? (
              <div className="mt-2 space-y-1 text-xs text-[#454D49]">
                <p>Courier: <strong>{order.shipment.courierName ?? 'Assigned'}</strong></p>
                <p className="font-mono">AWB: {order.shipment.awbCode ?? 'Pending pickup'}</p>
                <p>Status: {order.shipment.status}</p>
                {order.shipment.trackingUrl ? (
                  <a
                    href={order.shipment.trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block pt-1 font-bold text-[#E85D2A] underline"
                  >
                    Track Live Shipment ↗
                  </a>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs text-[#646C68]">Awaiting warehouse dispatch</p>
            )}
          </div>

          <div className="border-t border-[#EFECE6] pt-4 text-xs text-[#454D49]">
            <p className="font-extrabold text-[#111815]">Delivery Address</p>
            <p className="mt-1">{order.addressSnapshot.recipientName}</p>
            <p>
              {order.addressSnapshot.line1}, {order.addressSnapshot.city},{' '}
              {order.addressSnapshot.state} - {order.addressSnapshot.postalCode}
            </p>
          </div>
        </div>
      </div>

      {/* Line Items + GST */}
      <div className="mt-6 rounded-2xl border border-[#E2DFD7] bg-white p-6">
        <h2 className="text-sm font-extrabold text-[#111815]">Items &amp; GST Summary</h2>
        <div className="mt-4 divide-y divide-[#EFECE6]">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-3 text-xs">
              <div className="flex items-center gap-3">
                <img
                  src={item.imageUrl || '/images/product-placeholder.svg'}
                  alt={item.productName}
                  className="h-12 w-12 rounded-xl bg-[#F4F2EC] object-cover"
                />
                <div>
                  <p className="font-bold text-[#111815]">{item.productName}</p>
                  <p className="text-[#646C68]">
                    {item.variantTitle} · Qty {item.quantity} · SKU {item.sku}
                  </p>
                </div>
              </div>
              <span className="font-mono font-bold text-[#142E24]">
                {formatInr(item.totalPaise)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-1.5 border-t border-[#EFECE6] pt-4 text-xs text-[#646C68]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-mono">{formatInr(order.subtotalPaise)}</span>
          </div>
          {order.discountPaise > 0 ? (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span className="font-mono">-{formatInr(order.discountPaise)}</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>
              GST ({order.igstPaise > 0 ? 'IGST' : 'CGST + SGST'})
            </span>
            <span className="font-mono">{formatInr(order.taxPaise)}</span>
          </div>
          <div className="flex justify-between text-sm font-extrabold text-[#111815]">
            <span>Total Paid</span>
            <span className="font-mono text-[#142E24]">{formatInr(order.totalPaise)}</span>
          </div>
        </div>

        {order.status === 'DELIVERED' ? (
          <div className="mt-5 flex justify-end">
            <Link
              href={`/account/returns?orderId=${order.id}`}
              className="inline-flex items-center gap-2 rounded-full border border-[#D4D0C7] px-5 py-2 text-xs font-bold text-[#111815]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Request Return
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
