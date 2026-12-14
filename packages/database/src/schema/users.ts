import { randomUUID } from 'node:crypto';
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { roles } from './roles';

export const users = pgTable(
  'User',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    email: text('email').notNull(),
    phone: text('phone'),
    passwordHash: text('passwordHash').notNull(),
    firstName: text('firstName').notNull(),
    lastName: text('lastName').notNull(),
    avatarUrl: text('avatarUrl'),
    isEmailVerified: boolean('isEmailVerified').notNull().default(false),
    emailVerifiedAt: timestamp('emailVerifiedAt', { mode: 'date', precision: 3 }),
    emailVerifyTokenHash: text('emailVerifyTokenHash'),
    emailVerifyExpiresAt: timestamp('emailVerifyExpiresAt', { mode: 'date', precision: 3 }),
    resetPasswordTokenHash: text('resetPasswordTokenHash'),
    resetPasswordExpiresAt: timestamp('resetPasswordExpiresAt', { mode: 'date', precision: 3 }),
    twoFactorEnabled: boolean('twoFactorEnabled').notNull().default(false),
    twoFactorSecret: text('twoFactorSecret'),
    isActive: boolean('isActive').notNull().default(true),
    lastLoginAt: timestamp('lastLoginAt', { mode: 'date', precision: 3 }),
    roleId: text('roleId')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict', onUpdate: 'cascade' }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('User_email_key').on(t.email),
    index('User_roleId_idx').on(t.roleId),
    index('User_createdAt_idx').on(t.createdAt),
  ],
);
