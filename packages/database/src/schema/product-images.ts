import { randomUUID } from 'node:crypto';
import { boolean, index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { products } from './products';

export const productImages = pgTable(
  'ProductImage',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    url: text('url').notNull(),
    altText: text('altText'),
    publicId: text('publicId'),
    sortOrder: integer('sortOrder').notNull().default(0),
    isPrimary: boolean('isPrimary').notNull().default(false),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [index('ProductImage_productId_sortOrder_idx').on(t.productId, t.sortOrder)],
);
