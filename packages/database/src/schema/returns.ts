import { randomUUID } from 'node:crypto';
import { boolean, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { returnStatusEnum } from './enums';
import { orderItems, orders } from './orders';
import { users } from './users';

export const returnRequests = pgTable(
  'ReturnRequest',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    returnNumber: text('returnNumber').notNull(),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    reason: text('reason').notNull(),
    description: text('description').notNull(),
    status: returnStatusEnum('status').notNull().default('REQUESTED'),
    pickupAwb: text('pickupAwb'),
    adminNotes: text('adminNotes'),
    refundAmountPaise: integer('refundAmountPaise').notNull().default(0),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('ReturnRequest_returnNumber_key').on(t.returnNumber),
    index('ReturnRequest_orderId_idx').on(t.orderId),
    index('ReturnRequest_userId_status_idx').on(t.userId, t.status),
  ],
);

export const returnItems = pgTable(
  'ReturnItem',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    returnRequestId: text('returnRequestId')
      .notNull()
      .references(() => returnRequests.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    orderItemId: text('orderItemId')
      .notNull()
      .references(() => orderItems.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    quantity: integer('quantity').notNull(),
    condition: text('condition').notNull().default('TRIED_ON'),
    restockable: boolean('restockable').notNull().default(true),
  },
  (t) => [index('ReturnItem_returnRequestId_idx').on(t.returnRequestId)],
);
