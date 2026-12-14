import { randomUUID } from 'node:crypto';
import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { shipmentStatusEnum } from './enums';
import { orders } from './orders';

export const shipments = pgTable(
  'Shipment',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade', onUpdate: 'cascade' }),
    provider: text('provider').notNull().default('SHIPROCKET'),
    shiprocketOrderId: text('shiprocketOrderId'),
    shiprocketShipmentId: text('shiprocketShipmentId'),
    awbCode: text('awbCode'),
    courierName: text('courierName'),
    trackingUrl: text('trackingUrl'),
    status: shipmentStatusEnum('status').notNull().default('PENDING'),
    weightGrams: integer('weightGrams').notNull().default(500),
    labelUrl: text('labelUrl'),
    estimatedDelivery: timestamp('estimatedDelivery', { mode: 'date', precision: 3 }),
    shippedAt: timestamp('shippedAt', { mode: 'date', precision: 3 }),
    deliveredAt: timestamp('deliveredAt', { mode: 'date', precision: 3 }),
    rawResponse: jsonb('rawResponse').$type<Record<string, unknown>>(),
    createdAt: timestamp('createdAt', { mode: 'date', precision: 3 }).notNull().defaultNow(),
    updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex('Shipment_orderId_key').on(t.orderId),
    index('Shipment_awbCode_idx').on(t.awbCode),
  ],
);
