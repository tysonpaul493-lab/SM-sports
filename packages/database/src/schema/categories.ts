import { randomUUID } from 'node:crypto';
import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const categories = pgTable(
  'Category',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    imageUrl: text('imageUrl'),
    icon: text('icon'),
    parentId: text('parentId').references((): AnyPgColumn => categories.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    sortOrder: integer('sortOrder').notNull().default(0),
    isActive: boolean('isActive').notNull().default(true),
    isFeatured: boolean('isFeatured').notNull().default(false),
    metaTitle: text('metaTitle'),
    metaDescription: text('metaDescription'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Category_slug_key').on(t.slug),
    index('Category_parentId_idx').on(t.parentId),
    index('Category_isActive_sortOrder_idx').on(t.isActive, t.sortOrder),
  ],
);
