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

interface CheckoutPreview {
  items: Array<{
    variantId: string;
    productId: string;
    productName: string;
    variantTitle: string;
    sku: string;
    imageUrl?: string | null;
    quantity: number;
    unitPricePaise: number;
    lineSubtotalPaise: number;
    gstRateBps: number;
    availableStock: number;
  }>;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalPaise: number;
  couponCode: string | null;
  codEnabled: boolean;
  codEligible: boolean;
  codMaxOrderPaise: number;
  razorpayEnabled: boolean;
  razorpayConfigured: boolean;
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
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);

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

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setPreviewError('');
    const body: Record<string, unknown> = {
      addressId: selectedAddressId || undefined,
      couponCode: appliedCoupon || cart?.coupon?.code || undefined,
    };
    if (buyNowVariant) {
      body.buyNowItem = { variantId: buyNowVariant, quantity: buyNowQty };
    }
    api
      .post<CheckoutPreview>('/checkout/preview', body)
      .then((res) => {
        if (cancelled) return;
        setPreview(res.data);
        if (
          (!res.data.razorpayEnabled || !res.data.razorpayConfigured) &&
          res.data.codEligible &&
          paymentMethod !== 'COD'
        ) {
          setPaymentMethod('COD');
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
          'Failed to calculate server checkout totals';
        setPreviewError(Array.isArray(msg) ? msg.join(', ') : msg);
      });
    return () => {
      cancelled = true;
    };
  }, [
    user,
    selectedAddressId,
    appliedCoupon,
    cart?.itemCount,
    cart?.subtotalPaise,
    cart?.coupon?.code,
    buyNowVariant,
    buyNowQty,
  ]);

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
        couponCode: appliedCoupon || couponCode || cart?.coupon?.code || undefined,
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
            {preview && (!preview.razorpayEnabled || !preview.razorpayConfigured) ? (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
                Online Razorpay payments require live Razorpay API credentials on the server.
                {preview.codEligible
                  ? ' Cash on Delivery is available for this order.'
                  : ' Please contact store support to enable payments.'}
              </p>
            ) : null}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                {
                  id: 'RAZORPAY_UPI',
                  label: 'UPI (GPay / PhonePe / Paytm)',
                  sub: 'Instant zero-fee UPI',
                  disabled: Boolean(preview && (!preview.razorpayEnabled || !preview.razorpayConfigured)),
                },
                {
                  id: 'RAZORPAY_CARD',
                  label: 'Credit / Debit Cards',
                  sub: 'Visa, Mastercard, RuPay',
                  disabled: Boolean(preview && (!preview.razorpayEnabled || !preview.razorpayConfigured)),
                },
                {
                  id: 'RAZORPAY_NETBANKING',
                  label: 'Net Banking',
                  sub: 'All major Indian banks',
                  disabled: Boolean(preview && (!preview.razorpayEnabled || !preview.razorpayConfigured)),
                },
                {
                  id: 'RAZORPAY_WALLET',
                  label: 'Wallets',
                  sub: 'Supported Razorpay wallets',
                  disabled: Boolean(preview && (!preview.razorpayEnabled || !preview.razorpayConfigured)),
                },
                {
                  id: 'COD',
                  label: 'Cash on Delivery (COD)',
                  sub: !preview
                    ? 'Checking eligibility...'
                    : !preview.codEnabled
                      ? 'Disabled by store settings'
                      : preview.codEligible
                        ? `Eligible up to ${formatInr(preview.codMaxOrderPaise)}`
                        : `Orders up to ${formatInr(preview.codMaxOrderPaise)} only`,
                  disabled: Boolean(preview && !preview.codEligible),
                },
              ].map((m) => (
                <motion.button
                  whileHover={m.disabled ? undefined : { scale: 1.02 }}
                  whileTap={m.disabled ? undefined : { scale: 0.97 }}
                  key={m.id}
                  type="button"
                  disabled={m.disabled}
                  onClick={() => !m.disabled && setPaymentMethod(m.id as typeof paymentMethod)}
                  className={`rounded-2xl border-2 p-4 text-left transition ${
                    m.disabled
                      ? 'cursor-not-allowed border-[#E2DFD7] bg-[#F7F6F2] opacity-55'
                      : paymentMethod === m.id
                        ? 'cursor-pointer border-[#142E24] bg-[#F7F6F2]'
                        : 'cursor-pointer border-[#E2DFD7] bg-white'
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

          <div className="max-h-56 space-y-2.5 overflow-y-auto">
            {(preview?.items ?? []).length > 0
              ? preview!.items.map((item) => (
                  <div key={item.variantId} className="flex justify-between gap-2 text-xs">
                    <span className="text-[#454D49]">
                      {item.productName} ({item.variantTitle}) × {item.quantity}
                    </span>
                    <span className="font-mono font-bold text-[#111815]">
                      {formatInr(item.lineSubtotalPaise)}
                    </span>
                  </div>
                ))
              : (cart?.items ?? []).map((item) => (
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

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedCoupon(couponCode.trim().toUpperCase());
            }}
            className="flex gap-2"
          >
            <input
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="Enter Promo Code"
              className="h-10 flex-1 rounded-xl border border-[#D4D0C7] px-3 text-xs uppercase"
            />
            <button
              type="submit"
              className="h-10 rounded-xl bg-[#142E24] px-4 text-xs font-bold text-white cursor-pointer"
            >
              Apply
            </button>
          </form>
          {preview?.couponCode ? (
            <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              <span>Applied code: {preview.couponCode}</span>
              <button
                type="button"
                onClick={() => {
                  setCouponCode('');
                  setAppliedCoupon('');
                }}
                className="font-bold underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          ) : null}
          {previewError ? <p className="text-xs font-semibold text-red-600">{previewError}</p> : null}

          {preview ? (
            <div className="space-y-2 border-t border-[#EFECE6] pt-4 text-xs text-[#646C68]">
              <div className="flex justify-between">
                <span>Subtotal (incl. GST)</span>
                <span className="font-mono font-bold text-[#111815]">
                  {formatInr(preview.subtotalPaise)}
                </span>
              </div>
              {preview.discountPaise > 0 ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon Discount</span>
                  <span className="font-mono font-bold">-{formatInr(preview.discountPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>Shipping</span>
                <span className="font-mono font-bold text-[#111815]">
                  {preview.shippingPaise === 0 ? 'FREE' : formatInr(preview.shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>Included GST ({preview.igstPaise > 0 ? 'IGST' : 'CGST + SGST'})</span>
                <span className="font-mono">{formatInr(preview.taxPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-[#EFECE6] pt-3 text-base font-extrabold text-[#111815]">
                <span>Total</span>
                <span className="font-mono text-[#142E24]">{formatInr(preview.totalPaise)}</span>
              </div>
            </div>
          ) : null}

          <motion.button
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            disabled={
              submitting ||
              !preview ||
              preview.items.length === 0 ||
              (paymentMethod !== 'COD' && (!preview.razorpayEnabled || !preview.razorpayConfigured)) ||
              (paymentMethod === 'COD' && !preview.codEligible)
            }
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
