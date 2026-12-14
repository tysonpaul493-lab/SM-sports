import { randomUUID } from 'node:crypto';
import { pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { roles } from './roles';

export const permissions = pgTable(
  'Permission',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    resource: text('resource').notNull(),
    action: text('action').notNull(),
    slug: text('slug').notNull(),
    description: text('description'),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('Permission_slug_key').on(t.slug),
    uniqueIndex('Permission_resource_action_key').on(t.resource, t.action),
  ],
);

export const rolePermissions = pgTable(
  'RolePermission',
  {
    roleId: text('roleId')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    permissionId: text('permissionId')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
  },
  (t) => [primaryKey({ name: 'RolePermission_pkey', columns: [t.roleId, t.permissionId] })],
);
