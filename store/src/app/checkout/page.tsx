'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, CreditCard, Lock, MapPin, Plus, ShieldCheck, Truck } from 'lucide-react';
import { motion } from 'motion/react';
import { MotionPage } from '@sm-sports/ui';
import { formatInr } from '@sm-sports/shared';
import { addressSchema, type AddressFormInput, type AddressInput } from '@sm-sports/validation';
import { useCart } from '@/hooks/use-cart';
import { api } from '@/lib/api';
import { useCommerceStore } from '@/store/commerce.store';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

interface AddressRecord {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
}

function CheckoutContent() {
  const router = useRouter();
  const sp = useSearchParams();
  const buyNowVariant = sp.get('buyNowVariant');
  const buyNowQty = Number(sp.get('qty') || 1);

  const user = useCommerceStore((s) => s.user);
  const { cart, refetch } = useCart();

  const [addresses, setAddresses] = useState<AddressRecord[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<
    'RAZORPAY_UPI' | 'RAZORPAY_CARD' | 'RAZORPAY_NETBANKING' | 'RAZORPAY_WALLET' | 'COD'
  >('RAZORPAY_UPI');
  const [couponCode, setCouponCode] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);
  const [simRazorpay, setSimRazorpay] = useState<{
    orderId: string;
    orderNumber: string;
    razorpayOrderId: string;
    amountPaise: number;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddressFormInput, unknown, AddressInput>({
    resolver: zodResolver(addressSchema),
    defaultValues: { label: 'Home', country: 'India', isDefault: true },
  });

  useEffect(() => {
    if (!user) return;
    api
      .get<AddressRecord[]>('/users/me/addresses')
      .then((res) => {
        setAddresses(res.data);
        const def = res.data.find((a) => a.isDefault) ?? res.data[0];
        if (def) setSelectedAddressId(def.id);
        else setShowNewAddress(true);
      })
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-[#E2DFD7] bg-white p-10">
          <Lock className="mx-auto h-10 w-10 text-[#142E24]" />
          <h1 className="mt-4 font-[var(--font-display)] text-2xl font-extrabold text-[#111815]">
            Sign In To Complete Checkout
          </h1>
          <p className="mt-2 text-sm text-[#646C68]">
            Your shopping bag is preserved and will merge automatically when you sign in.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href="/account/login?next=/checkout"
              className="rounded-full bg-[#E85D2A] px-7 py-3 text-xs font-bold text-white"
            >
              Sign In
            </Link>
            <Link
              href="/account/register?next=/checkout"
              className="rounded-full border border-[#D4D0C7] px-7 py-3 text-xs font-bold text-[#111815]"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  async function onCreateAddress(data: AddressInput) {
    setErrorMsg('');
    try {
      const res = await api.post<AddressRecord>('/users/me/addresses', data);
      setAddresses((prev) => [res.data, ...prev]);
      setSelectedAddressId(res.data.id);
      setShowNewAddress(false);
      reset();
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          'Failed to save address',
      );
    }
  }

  async function handlePlaceOrder() {
    setErrorMsg('');
    if (!selectedAddressId) {
      setErrorMsg('Please select or add a delivery address.');
      return;
    }
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        addressId: selectedAddressId,
        paymentMethod,
        couponCode: couponCode || cart?.coupon?.code || undefined,
        notes: notes || undefined,
      };
      if (buyNowVariant) {
        payload.buyNowItem = { variantId: buyNowVariant, quantity: buyNowQty };
      }

      const { data } = await api.post<{
        order: { id: string; orderNumber: string; totalPaise: number };
        razorpay: {
          keyId: string;
          razorpayOrderId: string;
          amountPaise: number;
          currency: string;
        } | null;
      }>('/checkout', payload);

      if (paymentMethod === 'COD' || !data.razorpay) {
        await refetch();
        router.push(`/orders/${data.order.orderNumber}`);
        return;
      }

      if (data.razorpay.keyId === 'rzp_demo_frontend') {
        setSimRazorpay({
          orderId: data.order.id,
          orderNumber: data.order.orderNumber,
          razorpayOrderId: data.razorpay.razorpayOrderId,
          amountPaise: data.razorpay.amountPaise,
        });
        return;
      }

      if (!window.Razorpay || !razorpayLoaded) {
        setErrorMsg(
          'Razorpay Checkout script did not finish loading. Please retry or check network connectivity.',
        );
        setSubmitting(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: data.razorpay.keyId,
        amount: data.razorpay.amountPaise,
        currency: data.razorpay.currency,
        name: 'SM Sports',
        description: `Order ${data.order.orderNumber}`,
        order_id: data.razorpay.razorpayOrderId,
        prefill: {
          name: `${user?.firstName} ${user?.lastName}`,
          email: user?.email,
          contact: user?.phone ?? '',
        },
        theme: { color: '#142E24' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await api.post('/payments/razorpay/verify', {
              orderId: data.order.id,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            await refetch();
            router.push(`/orders/${data.order.orderNumber}`);
          } catch {
            setErrorMsg('Payment signature verification failed. Please contact support.');
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      });

      rzp.on('payment.failed', async (resp: Record<string, unknown>) => {
        const errObj = resp.error as { code?: string; description?: string } | undefined;
        await api
          .post('/payments/razorpay/failed', {
            orderId: data.order.id,
            razorpayOrderId: data.razorpay?.razorpayOrderId,
            code: errObj?.code,
            description: errObj?.description,
          })
          .catch(() => {});
        setErrorMsg(errObj?.description ?? 'Payment failed at gateway');
        setSubmitting(false);
      });

      rzp.open();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Could not place order';
      setErrorMsg(Array.isArray(msg) ? msg.join(', ') : msg);
      setSubmitting(false);
    }
  }

  return (
    <MotionPage className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        onLoad={() => setRazorpayLoaded(true)}
      />

      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#E85D2A]">
          Encrypted Checkout
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-3xl font-extrabold text-[#111815]">
          Shipping &amp; Razorpay Payment
        </h1>
      </div>

      {errorMsg ? (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm font-semibold text-red-700">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="space-y-6">
          {/* Step 1: Delivery Address */}
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#111815]">
                <MapPin className="h-4 w-4 text-[#E85D2A]" /> 1. Delivery Address
              </h2>
              <button
                type="button"
                onClick={() => setShowNewAddress(!showNewAddress)}
                className="inline-flex items-center gap-1 rounded-full bg-[#EFECE6] px-3.5 py-1.5 text-xs font-bold text-[#142E24] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Address
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {addresses.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAddressId(a.id)}
                  className={`rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                    selectedAddressId === a.id
                      ? 'border-[#142E24] bg-[#F7F6F2]'
                      : 'border-[#E2DFD7] bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#142E24] px-2.5 py-0.5 text-[10px] font-bold uppercase text-white">
                      {a.label}
                    </span>
                    {selectedAddressId === a.id ? (
                      <CheckCircle2 className="h-4 w-4 text-[#142E24]" />
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#111815]">{a.recipientName}</p>
                  <p className="mt-1 text-xs text-[#646C68]">
                    {a.line1}, {a.city}, {a.state} - {a.postalCode}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#111815]">+91 {a.phone}</p>
                </button>
              ))}
            </div>

            {showNewAddress ? (
              <form
                onSubmit={handleSubmit(onCreateAddress)}
                className="mt-5 grid gap-3 rounded-2xl bg-[#F7F6F2] p-5 sm:grid-cols-2"
              >
                <div>
                  <input
                    {...register('label')}
                    placeholder="Label (Home / Office)"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                </div>
                <div>
                  <input
                    {...register('recipientName')}
                    placeholder="Recipient Full Name"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                  {errors.recipientName ? (
                    <p className="mt-1 text-[11px] text-red-600">{errors.recipientName.message}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    {...register('phone')}
                    placeholder="10-digit Mobile Number"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                  {errors.phone ? (
                    <p className="mt-1 text-[11px] text-red-600">{errors.phone.message}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    {...register('postalCode')}
                    placeholder="6-digit PIN Code"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                  {errors.postalCode ? (
                    <p className="mt-1 text-[11px] text-red-600">{errors.postalCode.message}</p>
                  ) : null}
                </div>
                <div className="sm:col-span-2">
                  <input
                    {...register('line1')}
                    placeholder="Flat, House No., Building, Street"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                  {errors.line1 ? (
                    <p className="mt-1 text-[11px] text-red-600">{errors.line1.message}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    {...register('city')}
                    placeholder="City"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                </div>
                <div>
                  <input
                    {...register('state')}
                    placeholder="State (e.g. Maharashtra)"
                    className="h-10 w-full rounded-xl border border-[#D4D0C7] bg-white px-3 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    className="rounded-full bg-[#142E24] px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    Save &amp; Select Address
                  </button>
                </div>
              </form>
            ) : null}
          </div>

          {/* Step 2: Payment Method */}
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#111815]">
              <CreditCard className="h-4 w-4 text-[#E85D2A]" /> 2. Payment Method
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                { id: 'RAZORPAY_UPI', label: 'UPI (GPay / PhonePe / Paytm)', sub: 'Instant zero-fee UPI' },
                { id: 'RAZORPAY_CARD', label: 'Credit / Debit Cards', sub: 'Visa, Mastercard, RuPay' },
                { id: 'RAZORPAY_NETBANKING', label: 'Net Banking', sub: 'All major Indian banks' },
                { id: 'RAZORPAY_WALLET', label: 'Wallets', sub: 'Supported Razorpay wallets' },
                { id: 'COD', label: 'Cash on Delivery (COD)', sub: 'Up to ₹15,000 eligible' },
              ].map((m) => (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                  className={`rounded-2xl border-2 p-4 text-left transition cursor-pointer ${
                    paymentMethod === m.id
                      ? 'border-[#142E24] bg-[#F7F6F2]'
                      : 'border-[#E2DFD7] bg-white'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#111815]">{m.label}</p>
                  <p className="mt-1 text-[11px] text-[#646C68]">{m.sub}</p>
                </motion.button>
              ))}
            </div>

            <div className="mt-4">
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                placeholder="Optional delivery instructions or club GST note..."
                className="w-full rounded-xl border border-[#D4D0C7] p-3 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="h-fit rounded-2xl border border-[#E2DFD7] bg-white p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#111815]">Checkout Summary</h2>

          {buyNowVariant ? (
            <p className="rounded-xl bg-[#EFECE6] px-3 py-2 text-xs font-semibold text-[#142E24]">
              Express Buy Now Checkout (Quantity: {buyNowQty})
            </p>
          ) : (
            <div className="max-h-56 space-y-2.5 overflow-y-auto">
              {(cart?.items ?? []).map((item) => (
                <div key={item.id} className="flex justify-between gap-2 text-xs">
                  <span className="text-[#454D49]">
                    {item.product.name} × {item.quantity}
                  </span>
                  <span className="font-mono font-bold text-[#111815]">
                    {formatInr(item.lineTotalPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div>
            <input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Override / Apply Promo Code"
              className="h-10 w-full rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase"
            />
          </div>

          {!buyNowVariant && cart ? (
            <div className="space-y-2 border-t border-[#EFECE6] pt-4 text-xs text-[#646C68]">
              <div className="flex justify-between">
                <span>Subtotal (incl. GST)</span>
                <span className="font-mono font-bold text-[#111815]">
                  {formatInr(cart.subtotalPaise)}
                </span>
              </div>
              {cart.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span className="font-mono font-bold">-{formatInr(cart.discountPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-mono font-bold text-[#111815]">
                  {cart.shippingPaise === 0 ? 'FREE' : formatInr(cart.shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#EFECE6] pt-3 text-base font-extrabold text-[#111815]">
                <span>Total</span>
                <span className="font-mono text-[#142E24]">{formatInr(cart.totalPaise)}</span>
              </div>
            </div>
          ) : null}

          <motion.button
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            disabled={submitting}
            onClick={handlePlaceOrder}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#E85D2A] text-sm font-bold text-white transition hover:bg-[#C94A1C] disabled:opacity-60 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting
              ? 'Processing...'
              : paymentMethod === 'COD'
                ? 'Confirm COD Order'
                : 'Pay Securely with Razorpay'}
          </motion.button>

          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#646C68]">
            <Truck className="h-3.5 w-3.5" /> 256-bit HMAC Verified Payment &amp; Instant GST Invoice
          </p>
        </div>
      </div>

      {simRazorpay ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E2DFD7] bg-white shadow-2xl">
            <div className="bg-[#142E24] px-6 py-5 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#FF9F7A]">
                  Razorpay Checkout
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                  {simRazorpay.razorpayOrderId}
                </span>
              </div>
              <h3 className="mt-2 font-[var(--font-display)] text-2xl font-extrabold">
                SM Sports India
              </h3>
              <p className="mt-1 font-mono text-xl font-extrabold text-[#E6D5B8]">
                {formatInr(simRazorpay.amountPaise)}
              </p>
            </div>
            <div className="space-y-4 p-6 text-xs">
              <p className="text-[#454D49]">
                Paying for order <strong className="font-mono text-[#111815]">{simRazorpay.orderNumber}</strong>{' '}
                via <strong className="text-[#142E24]">{paymentMethod.replace('RAZORPAY_', '')}</strong>.
              </p>
              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    await api.post('/payments/razorpay/verify', {
                      orderId: simRazorpay.orderId,
                      razorpayOrderId: simRazorpay.razorpayOrderId,
                      razorpayPaymentId: `pay_sim_${Date.now()}`,
                      razorpaySignature: `sig_sim_${Date.now()}`,
                    });
                    await refetch();
                    const num = simRazorpay.orderNumber;
                    setSimRazorpay(null);
                    router.push(`/orders/${num}`);
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#142E24] font-bold text-white transition hover:bg-[#1E4536] cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" /> Complete Payment ({formatInr(simRazorpay.amountPaise)})
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await api.post('/payments/razorpay/failed', {
                      orderId: simRazorpay.orderId,
                      razorpayOrderId: simRazorpay.razorpayOrderId,
                      description: 'Simulated payment decline at gateway',
                    });
                    setSimRazorpay(null);
                    setErrorMsg('Payment failed at gateway simulation. Order stock restored.');
                    setSubmitting(false);
                  }}
                  className="h-10 w-full rounded-full border border-red-200 bg-red-50 font-bold text-red-700 transition hover:bg-red-100 cursor-pointer"
                >
                  Simulate Failed Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimRazorpay(null);
                    setSubmitting(false);
                  }}
                  className="h-9 w-full text-center font-semibold text-[#646C68] hover:text-[#111815] cursor-pointer"
                >
                  Cancel Checkout
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </MotionPage>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Preparing checkout...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}
