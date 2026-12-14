import { randomUUID } from 'node:crypto';
import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const auditLogs = pgTable(
  'AuditLog',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    actorId: text('actorId').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    actorEmail: text('actorEmail').notNull(),
    actorRole: text('actorRole').notNull(),
    action: text('action').notNull(),
    entityType: text('entityType').notNull(),
    entityId: text('entityId'),
    beforeData: jsonb('beforeData').$type<Record<string, unknown> | null>(),
    afterData: jsonb('afterData').$type<Record<string, unknown> | null>(),
    ipAddress: text('ipAddress'),
    userAgent: text('userAgent'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('AuditLog_entityType_entityId_idx').on(t.entityType, t.entityId),
    index('AuditLog_actorId_createdAt_idx').on(t.actorId, t.createdAt),
    index('AuditLog_createdAt_idx').on(t.createdAt),
  ],
);
