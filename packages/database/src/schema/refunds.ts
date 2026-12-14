import { randomUUID } from 'node:crypto';
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { refundStatusEnum } from './enums';
import { orders } from './orders';
import { payments } from './payments';
import { returnRequests } from './returns';
import { users } from './users';

export const refunds = pgTable(
  'Refund',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    paymentId: text('paymentId')
      .notNull()
      .references(() => payments.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    returnRequestId: text('returnRequestId').references(() => returnRequests.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    razorpayRefundId: text('razorpayRefundId'),
    amountPaise: integer('amountPaise').notNull(),
    currency: text('currency').notNull().default('INR'),
    reason: text('reason').notNull(),
    status: refundStatusEnum('status').notNull().default('PENDING'),
    processedById: text('processedById').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    processedAt: timestamp('processedAt', { mode: 'date', precision: 3 }),
    rawPayload: jsonb('rawPayload').$type<Record<string, unknown>>(),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Refund_razorpayRefundId_key').on(t.razorpayRefundId),
    index('Refund_orderId_idx').on(t.orderId),
    index('Refund_status_idx').on(t.status),
  ],
);
