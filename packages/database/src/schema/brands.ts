import { randomUUID } from 'node:crypto';
import { boolean, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const brands = pgTable(
  'Brand',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    logoUrl: text('logoUrl'),
    bannerUrl: text('bannerUrl'),
    description: text('description'),
    country: text('country'),
    isFeatured: boolean('isFeatured').notNull().default(false),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Brand_name_key').on(t.name),
    uniqueIndex('Brand_slug_key').on(t.slug),
  ],
);
