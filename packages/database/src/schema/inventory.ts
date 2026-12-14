import { randomUUID } from 'node:crypto';
import { index, integer, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { stockMovementTypeEnum } from './enums';
import { users } from './users';
import { productVariants } from './variants';

export const inventory = pgTable(
  'Inventory',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    variantId: text('variantId')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    quantityOnHand: integer('quantityOnHand').notNull().default(0),
    quantityReserved: integer('quantityReserved').notNull().default(0),
    quantityDamaged: integer('quantityDamaged').notNull().default(0),
    lowStockThreshold: integer('lowStockThreshold').notNull().default(5),
    reorderPoint: integer('reorderPoint').notNull().default(10),
    warehouseLocation: text('warehouseLocation').notNull().default('WH-MUM-01'),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Inventory_variantId_key').on(t.variantId),
    index('Inventory_quantityOnHand_idx').on(t.quantityOnHand),
  ],
);

export const stockMovements = pgTable(
  'StockMovement',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    variantId: text('variantId')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    inventoryId: text('inventoryId')
      .notNull()
      .references(() => inventory.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    type: stockMovementTypeEnum('type').notNull(),
    quantityDelta: integer('quantityDelta').notNull(),
    balanceAfter: integer('balanceAfter').notNull(),
    referenceType: text('referenceType'),
    referenceId: text('referenceId'),
    reason: text('reason').notNull(),
    performedById: text('performedById').references(() => users.id, {
      onDelete: 'set null',
      onUpdate: 'cascade',
    }),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
  },
  (t) => [
    index('StockMovement_variantId_createdAt_idx').on(t.variantId, t.createdAt),
    index('StockMovement_type_createdAt_idx').on(t.type, t.createdAt),
    index('StockMovement_referenceType_referenceId_idx').on(t.referenceType, t.referenceId),
  ],
);
