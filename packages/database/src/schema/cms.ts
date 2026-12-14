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
import { bannerPlacementEnum, ticketPriorityEnum, ticketStatusEnum } from './enums';
import { users } from './users';

export const banners = pgTable(
  'Banner',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    badgeText: text('badgeText'),
    ctaText: text('ctaText'),
    ctaLink: text('ctaLink'),
    imageUrl: text('imageUrl').notNull(),
    mobileImageUrl: text('mobileImageUrl'),
    placement: bannerPlacementEnum('placement').notNull().default('HERO_SLIDER'),
    sortOrder: integer('sortOrder').notNull().default(0),
    startsAt: timestamp('startsAt', { mode: 'date', precision: 3 }),
    endsAt: timestamp('endsAt', { mode: 'date', precision: 3 }),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('Banner_placement_isActive_sortOrder_idx').on(t.placement, t.isActive, t.sortOrder)],
);

export const articles = pgTable(
  'Article',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    title: text('title').notNull(),
    slug: text('slug').notNull(),
    excerpt: text('excerpt').notNull(),
    content: text('content').notNull(),
    coverImage: text('coverImage').notNull(),
    categoryTag: text('categoryTag').notNull(),
    authorName: text('authorName').notNull(),
    readMinutes: integer('readMinutes').notNull().default(5),
    isPublished: boolean('isPublished').notNull().default(true),
    publishedAt: timestamp('publishedAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex('Article_slug_key').on(t.slug)],
);

export const testimonials = pgTable('Testimonial', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => randomUUID()),
  authorName: text('authorName').notNull(),
  authorRole: text('authorRole').notNull(),
  sport: text('sport').notNull(),
  quote: text('quote').notNull(),
  rating: integer('rating').notNull().default(5),
  avatarUrl: text('avatarUrl'),
  isActive: boolean('isActive').notNull().default(true),
  sortOrder: integer('sortOrder').notNull().default(0),
  createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
});

export const newsletterSubscribers = pgTable(
  'NewsletterSubscriber',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    email: text('email').notNull(),
    isActive: boolean('isActive').notNull().default(true),
    subscribedAt: timestamp('subscribedAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('NewsletterSubscriber_email_key').on(t.email)],
);

export interface SupportTicketMessage {
  sender: string;
  senderRole: 'CUSTOMER' | 'ADMIN';
  text: string;
  at: string;
}

export const supportTickets = pgTable(
  'SupportTicket',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    ticketNumber: text('ticketNumber').notNull(),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    orderId: text('orderId'),
    subject: text('subject').notNull(),
    category: text('category').notNull(),
    priority: ticketPriorityEnum('priority').notNull().default('MEDIUM'),
    status: ticketStatusEnum('status').notNull().default('OPEN'),
    messages: jsonb('messages').$type<SupportTicketMessage[]>().notNull().default([]),
    assignedToId: text('assignedToId').references(() => users.id, {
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
    uniqueIndex('SupportTicket_ticketNumber_key').on(t.ticketNumber),
    index('SupportTicket_userId_status_idx').on(t.userId, t.status),
    index('SupportTicket_status_priority_idx').on(t.status, t.priority),
  ],
);
