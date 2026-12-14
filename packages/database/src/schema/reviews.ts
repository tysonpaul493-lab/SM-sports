import { randomUUID } from 'node:crypto';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { orders } from './orders';
import { products } from './products';
import { users } from './users';

export const reviews = pgTable(
  'Review',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    orderId: text('orderId').references(() => orders.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    rating: integer('rating').notNull(),
    title: text('title').notNull(),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('isVerifiedPurchase').notNull().default(false),
    isApproved: boolean('isApproved').notNull().default(true),
    images: jsonb('images').$type<string[]>().notNull().default([]),
    helpfulCount: integer('helpfulCount').notNull().default(0),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Review_productId_userId_key').on(t.productId, t.userId),
    index('Review_productId_isApproved_idx').on(t.productId, t.isApproved),
  ],
);
