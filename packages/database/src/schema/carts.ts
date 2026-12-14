import { randomUUID } from 'node:crypto';
import { integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { coupons } from './coupons';
import { users } from './users';
import { productVariants } from './variants';

export const carts = pgTable(
  'Cart',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: text('userId').references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    sessionId: text('sessionId'),
    couponId: text('couponId').references(() => coupons.id, {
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
    uniqueIndex('Cart_userId_key').on(t.userId),
    uniqueIndex('Cart_sessionId_key').on(t.sessionId),
  ],
);

export const cartItems = pgTable(
  'CartItem',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    cartId: text('cartId')
      .notNull()
      .references(() => carts.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    variantId: text('variantId')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex('CartItem_cartId_variantId_key').on(t.cartId, t.variantId)],
);
