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
import { gatewayPaymentStatusEnum, webhookEventStatusEnum } from './enums';
import { orders } from './orders';

export const payments = pgTable(
  'Payment',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    gateway: text('gateway').notNull().default('RAZORPAY'),
    razorpayOrderId: text('razorpayOrderId'),
    razorpayPaymentId: text('razorpayPaymentId'),
    razorpaySignature: text('razorpaySignature'),
    method: text('method'),
    bank: text('bank'),
    wallet: text('wallet'),
    vpa: text('vpa'),
    cardNetwork: text('cardNetwork'),
    cardLast4: text('cardLast4'),
    amountPaise: integer('amountPaise').notNull(),
    currency: text('currency').notNull().default('INR'),
    status: gatewayPaymentStatusEnum('status').notNull().default('CREATED'),
    failureCode: text('failureCode'),
    failureReason: text('failureReason'),
    rawPayload: jsonb('rawPayload').$type<Record<string, unknown>>(),
    capturedAt: timestamp('capturedAt', { mode: 'date', precision: 3 }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Payment_razorpayOrderId_key').on(t.razorpayOrderId),
    uniqueIndex('Payment_razorpayPaymentId_key').on(t.razorpayPaymentId),
    index('Payment_orderId_idx').on(t.orderId),
    index('Payment_status_idx').on(t.status),
  ],
);

export const paymentWebhookEvents = pgTable(
  'PaymentWebhookEvent',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    eventId: text('eventId').notNull(),
    eventType: text('eventType').notNull(),
    razorpayOrderId: text('razorpayOrderId'),
    razorpayPaymentId: text('razorpayPaymentId'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    signature: text('signature').notNull(),
    status: webhookEventStatusEnum('status').notNull().default('RECEIVED'),
    errorMessage: text('errorMessage'),
    processedAt: timestamp('processedAt', { mode: 'date', precision: 3 }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('PaymentWebhookEvent_eventId_key').on(t.eventId),
    index('PaymentWebhookEvent_eventType_status_idx').on(t.eventType, t.status),
    index('PaymentWebhookEvent_razorpayOrderId_idx').on(t.razorpayOrderId),
  ],
);
