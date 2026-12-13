import { z } from 'zod';

export const addToCartSchema = z.object({
  variantId: z.string().min(1, 'Variant is required'),
  quantity: z.number().int().min(1).max(25).default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(25),
});

export const checkoutCreateSchema = z.object({
  addressId: z.string().min(1, 'Delivery address is required'),
  paymentMethod: z
    .enum([
      'RAZORPAY_UPI',
      'RAZORPAY_CARD',
      'RAZORPAY_NETBANKING',
      'RAZORPAY_WALLET',
      'COD',
    ])
    .default('RAZORPAY_UPI'),
  couponCode: z.string().trim().toUpperCase().optional().or(z.literal('')),
  notes: z.string().trim().max(400).optional().or(z.literal('')),
  buyNowItem: z
    .object({
      variantId: z.string().min(1),
      quantity: z.number().int().min(1).max(25),
    })
    .optional(),
});

export const verifyRazorpayPaymentSchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export const couponSchema = z.object({
  code: z.string().trim().min(3).max(32).toUpperCase(),
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(300).optional().nullable(),
  type: z.enum(['PERCENTAGE', 'FIXED_PAISE', 'FREE_SHIPPING']),
  value: z.number().int().nonnegative(),
  maxDiscountPaise: z.number().int().positive().optional().nullable(),
  minOrderPaise: z.number().int().nonnegative().default(0),
  usageLimit: z.number().int().positive().optional().nullable(),
  perUserLimit: z.number().int().positive().default(1),
  startsAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  isActive: z.boolean().default(true),
});

export const reviewCreateSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  comment: z.string().trim().min(10).max(2000),
  images: z.array(z.string()).max(5).default([]),
});

export const returnRequestSchema = z.object({
  orderId: z.string().min(1),
  reason: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(1000),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        quantity: z.number().int().positive(),
        condition: z.enum(['UNOPENED', 'TRIED_ON', 'DEFECTIVE', 'DAMAGED']).default('TRIED_ON'),
      }),
    )
    .min(1, 'Select at least one item to return'),
});

export const stockAdjustmentSchema = z.object({
  variantId: z.string().min(1),
  type: z.enum(['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'DAMAGED', 'RETURNED']),
  quantity: z.number().int().refine((n) => n !== 0, 'Quantity cannot be zero'),
  reason: z.string().trim().min(3).max(240),
  warehouseLocation: z.string().trim().max(80).optional(),
});

export type CheckoutCreateInput = z.infer<typeof checkoutCreateSchema>;
export type VerifyRazorpayPaymentInput = z.infer<typeof verifyRazorpayPaymentSchema>;
export type CouponInput = z.infer<typeof couponSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
