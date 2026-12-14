import { randomUUID } from 'node:crypto';
import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { orderStatusEnum, paymentMethodEnum, paymentStatusEnum } from './enums';
import { products } from './products';
import { users } from './users';
import { productVariants } from './variants';

export interface OrderAddressSnapshot {
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  gstin?: string | null;
}

export const orders = pgTable(
  'Order',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderNumber: text('orderNumber').notNull(),
    invoiceNumber: text('invoiceNumber'),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    addressSnapshot: jsonb('addressSnapshot').$type<OrderAddressSnapshot>().notNull(),
    billingSnapshot: jsonb('billingSnapshot').$type<OrderAddressSnapshot>().notNull(),
    status: orderStatusEnum('status').notNull().default('PENDING'),
    paymentStatus: paymentStatusEnum('paymentStatus').notNull().default('PENDING'),
    paymentMethod: paymentMethodEnum('paymentMethod').notNull().default('RAZORPAY_UPI'),
    currency: text('currency').notNull().default('INR'),
    subtotalPaise: integer('subtotalPaise').notNull(),
    discountPaise: integer('discountPaise').notNull().default(0),
    couponCode: text('couponCode'),
    shippingPaise: integer('shippingPaise').notNull().default(0),
    cgstPaise: integer('cgstPaise').notNull().default(0),
    sgstPaise: integer('sgstPaise').notNull().default(0),
    igstPaise: integer('igstPaise').notNull().default(0),
    taxPaise: integer('taxPaise').notNull().default(0),
    totalPaise: integer('totalPaise').notNull(),
    estimatedDeliveryAt: timestamp('estimatedDeliveryAt', { mode: 'date', precision: 3 }),
    deliveredAt: timestamp('deliveredAt', { mode: 'date', precision: 3 }),
    cancelledAt: timestamp('cancelledAt', { mode: 'date', precision: 3 }),
    cancelReason: text('cancelReason'),
    notes: text('notes'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Order_orderNumber_key').on(t.orderNumber),
    uniqueIndex('Order_invoiceNumber_key').on(t.invoiceNumber),
    index('Order_userId_createdAt_idx').on(t.userId, t.createdAt),
    index('Order_status_paymentStatus_idx').on(t.status, t.paymentStatus),
    index('Order_createdAt_idx').on(t.createdAt),
  ],
);

export const orderItems = pgTable(
  'OrderItem',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    variantId: text('variantId')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    productName: text('productName').notNull(),
    variantTitle: text('variantTitle').notNull(),
    sku: text('sku').notNull(),
    hsnCode: text('hsnCode').notNull().default('9506'),
    imageUrl: text('imageUrl'),
    quantity: integer('quantity').notNull(),
    unitMrpPaise: integer('unitMrpPaise').notNull(),
    unitPricePaise: integer('unitPricePaise').notNull(),
    unitCostPaise: integer('unitCostPaise').notNull().default(0),
    discountPaise: integer('discountPaise').notNull().default(0),
    gstRateBps: integer('gstRateBps').notNull().default(1800),
    taxPaise: integer('taxPaise').notNull().default(0),
    totalPaise: integer('totalPaise').notNull(),
  },
  (t) => [
    index('OrderItem_orderId_idx').on(t.orderId),
    index('OrderItem_productId_idx').on(t.productId),
    index('OrderItem_variantId_idx').on(t.variantId),
  ],
);

export const orderStatusHistory = pgTable(
  'OrderStatusHistory',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    fromStatus: orderStatusEnum('fromStatus'),
    toStatus: orderStatusEnum('toStatus').notNull(),
    note: text('note'),
    changedById: text('changedById'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [index('OrderStatusHistory_orderId_createdAt_idx').on(t.orderId, t.createdAt)],
);
