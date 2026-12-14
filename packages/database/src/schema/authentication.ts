import { randomUUID } from 'node:crypto';
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './users';

export const refreshTokens = pgTable(
  'RefreshToken',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: text('userId')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    tokenHash: text('tokenHash').notNull(),
    familyId: text('familyId').notNull(),
    replacedById: text('replacedById'),
    ipAddress: text('ipAddress'),
    userAgent: text('userAgent'),
    expiresAt: timestamp('expiresAt', { mode: 'date', precision: 3 }).notNull(),
    revokedAt: timestamp('revokedAt', { mode: 'date', precision: 3 }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('RefreshToken_tokenHash_key').on(t.tokenHash),
    index('RefreshToken_userId_idx').on(t.userId),
    index('RefreshToken_familyId_idx').on(t.familyId),
    index('RefreshToken_expiresAt_idx').on(t.expiresAt),
  ],
);

export const loginAudits = pgTable(
  'LoginAudit',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    userId: text('userId').references(() => users.id, { onDelete: 'set null', onUpdate: 'cascade' }),
    email: text('email').notNull(),
    portal: text('portal').notNull().default('STOREFRONT'),
    success: boolean('success').notNull(),
    reason: text('reason'),
    ipAddress: text('ipAddress'),
    userAgent: text('userAgent'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('LoginAudit_userId_idx').on(t.userId),
    index('LoginAudit_email_idx').on(t.email),
    index('LoginAudit_createdAt_idx').on(t.createdAt),
  ],
);
