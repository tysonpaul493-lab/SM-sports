import { randomUUID } from 'node:crypto';
import { boolean, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const suppliers = pgTable(
  'Supplier',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    name: text('name').notNull(),
    code: text('code').notNull(),
    contactName: text('contactName').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    gstin: text('gstin'),
    address: text('address').notNull(),
    paymentTerms: text('paymentTerms').notNull().default('Net 30'),
    leadTimeDays: integer('leadTimeDays').notNull().default(7),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex('Supplier_code_key').on(t.code)],
);
