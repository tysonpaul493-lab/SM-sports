import { randomUUID } from 'node:crypto';
import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { notificationChannelEnum, notificationStatusEnum } from './enums';
import { users } from './users';

export const notifications = pgTable(
  'Notification',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: text('userId').references(() => users.id, {
      onDelete: 'cascade',
      onUpdate: 'cascade',
    }),
    channel: notificationChannelEnum('channel').notNull().default('IN_APP'),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    isRead: boolean('isRead').notNull().default(false),
    sentAt: timestamp('sentAt', { mode: 'date', precision: 3 }),
    status: notificationStatusEnum('status').notNull().default('PENDING'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [index('Notification_userId_isRead_createdAt_idx').on(t.userId, t.isRead, t.createdAt)],
);
