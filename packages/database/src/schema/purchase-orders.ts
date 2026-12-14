import { randomUUID } from 'node:crypto';
import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { purchaseOrderStatusEnum } from './enums';
import { suppliers } from './suppliers';
import { users } from './users';
import { productVariants } from './variants';

export const purchaseOrders = pgTable(
  'PurchaseOrder',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    poNumber: text('poNumber').notNull(),
    supplierId: text('supplierId')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    status: purchaseOrderStatusEnum('status').notNull().default('DRAFT'),
    expectedDate: timestamp('expectedDate', { mode: 'date', precision: 3 }),
    receivedDate: timestamp('receivedDate', { mode: 'date', precision: 3 }),
    subtotalPaise: integer('subtotalPaise').notNull().default(0),
    taxPaise: integer('taxPaise').notNull().default(0),
    totalPaise: integer('totalPaise').notNull().default(0),
    notes: text('notes'),
    createdById: text('createdById').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('PurchaseOrder_poNumber_key').on(t.poNumber),
    index('PurchaseOrder_supplierId_status_idx').on(t.supplierId, t.status),
  ],
);

export const purchaseOrderItems = pgTable(
  'PurchaseOrderItem',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    purchaseOrderId: text('purchaseOrderId')
      .notNull()
      .references(() => purchaseOrders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    variantId: text('variantId')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    quantityOrdered: integer('quantityOrdered').notNull(),
    quantityReceived: integer('quantityReceived').notNull().default(0),
    unitCostPaise: integer('unitCostPaise').notNull(),
    totalPaise: integer('totalPaise').notNull(),
  },
  (t) => [index('PurchaseOrderItem_purchaseOrderId_idx').on(t.purchaseOrderId)],
);
