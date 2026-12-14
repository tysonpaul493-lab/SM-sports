import { randomUUID } from 'node:crypto';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { brands } from './brands';
import { categories } from './categories';
import { productStatusEnum } from './enums';

export const products = pgTable(
  'Product',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    skuPrefix: text('skuPrefix').notNull(),
    shortDescription: text('shortDescription').notNull(),
    description: text('description').notNull(),
    specifications: jsonb('specifications').$type<Record<string, string>>().notNull().default({}),
    sizeGuide: jsonb('sizeGuide').$type<
      Array<{
        size: string;
        chestOrLength: string;
        waistOrWidth: string;
        fitNote?: string;
      }>
    >(),
    warrantyInfo: text('warrantyInfo'),
    videoUrl: text('videoUrl'),
    categoryId: text('categoryId')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    brandId: text('brandId')
      .notNull()
      .references(() => brands.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    mrpPaise: integer('mrpPaise').notNull(),
    pricePaise: integer('pricePaise').notNull(),
    costPricePaise: integer('costPricePaise').notNull().default(0),
    gstRateBps: integer('gstRateBps').notNull().default(1800),
    hsnCode: text('hsnCode').notNull().default('9506'),
    weightGrams: integer('weightGrams').notNull().default(500),
    isFeatured: boolean('isFeatured').notNull().default(false),
    isTrending: boolean('isTrending').notNull().default(false),
    isBestSeller: boolean('isBestSeller').notNull().default(false),
    isNewArrival: boolean('isNewArrival').notNull().default(true),
    status: productStatusEnum('status').notNull().default('PUBLISHED'),
    ratingAvg: doublePrecision('ratingAvg').notNull().default(0),
    reviewCount: integer('reviewCount').notNull().default(0),
    metaTitle: text('metaTitle'),
    metaDescription: text('metaDescription'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Product_slug_key').on(t.slug),
    uniqueIndex('Product_skuPrefix_key').on(t.skuPrefix),
    index('Product_categoryId_status_idx').on(t.categoryId, t.status),
    index('Product_brandId_status_idx').on(t.brandId, t.status),
    index('Product_status_isFeatured_idx').on(t.status, t.isFeatured),
    index('Product_status_isTrending_idx').on(t.status, t.isTrending),
    index('Product_status_isBestSeller_idx').on(t.status, t.isBestSeller),
    index('Product_status_isNewArrival_idx').on(t.status, t.isNewArrival),
    index('Product_pricePaise_idx').on(t.pricePaise),
  ],
);

export const productAttributes = pgTable(
  'ProductAttribute',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    groupName: text('groupName').notNull().default('General'),
    name: text('name').notNull(),
    value: text('value').notNull(),
  },
  (t) => [
    index('ProductAttribute_productId_idx').on(t.productId),
    index('ProductAttribute_name_value_idx').on(t.name, t.value),
  ],
);
