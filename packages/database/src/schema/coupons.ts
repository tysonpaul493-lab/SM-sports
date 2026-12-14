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
import { couponTypeEnum } from './enums';
import { orders } from './orders';
import { users } from './users';

export const coupons = pgTable(
  'Coupon',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    code: text('code').notNull(),
    title: text('title').notNull(),
    description: text('description'),
    type: couponTypeEnum('type').notNull(),
    value: integer('value').notNull(),
    maxDiscountPaise: integer('maxDiscountPaise'),
    minOrderPaise: integer('minOrderPaise').notNull().default(0),
    usageLimit: integer('usageLimit'),
    perUserLimit: integer('perUserLimit').notNull().default(1),
    usedCount: integer('usedCount').notNull().default(0),
    applicableCategoryIds: jsonb('applicableCategoryIds').$type<string[]>().notNull().default([]),
    startsAt: timestamp('startsAt', { mode: 'date', precision: 3 }).notNull(),
    expiresAt: timestamp('expiresAt', { mode: 'date', precision: 3 }).notNull(),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Coupon_code_key').on(t.code),
    index('Coupon_isActive_startsAt_expiresAt_idx').on(t.isActive, t.startsAt, t.expiresAt),
  ],
);

export const couponUsages = pgTable(
  'CouponUsage',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    couponId: text('couponId')
      .notNull()
      .references(() => coupons.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    discountPaise: integer('discountPaise').notNull(),
    usedAt: timestamp('usedAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('CouponUsage_couponId_userId_idx').on(t.couponId, t.userId),
    index('CouponUsage_orderId_idx').on(t.orderId),
  ],
);
