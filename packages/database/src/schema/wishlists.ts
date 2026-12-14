import { randomUUID } from 'node:crypto';
import { pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { products } from './products';
import { users } from './users';
import { productVariants } from './variants';

export const wishlists = pgTable(
  'Wishlist',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex('Wishlist_userId_key').on(t.userId)],
);

export const wishlistItems = pgTable(
  'WishlistItem',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    wishlistId: text('wishlistId')
      .notNull()
      .references(() => wishlists.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    variantId: text('variantId').references(() => productVariants.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('WishlistItem_wishlistId_productId_key').on(t.wishlistId, t.productId)],
);
