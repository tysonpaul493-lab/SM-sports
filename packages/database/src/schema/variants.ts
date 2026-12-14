import { randomUUID } from 'node:crypto';
import { boolean, index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { products } from './products';

export const productVariants = pgTable(
  'ProductVariant',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    sku: text('sku').notNull(),
    title: text('title').notNull(),
    size: text('size'),
    color: text('color'),
    colorHex: text('colorHex'),
    weight: text('weight'),
    mrpPaise: integer('mrpPaise').notNull(),
    pricePaise: integer('pricePaise').notNull(),
    costPricePaise: integer('costPricePaise').notNull().default(0),
    imageUrl: text('imageUrl'),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('ProductVariant_sku_key').on(t.sku),
    index('ProductVariant_productId_isActive_idx').on(t.productId, t.isActive),
    index('ProductVariant_size_idx').on(t.size),
    index('ProductVariant_color_idx').on(t.color),
  ],
);
