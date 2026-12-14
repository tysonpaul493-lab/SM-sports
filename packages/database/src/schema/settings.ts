import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const storeSettings = pgTable('StoreSettings', {
  id: text('id').primaryKey().default('default'),
  storeName: text('storeName').notNull().default('SM Sports'),
  legalName: text('legalName').notNull().default('SM Sports Retail Pvt. Ltd.'),
  gstin: text('gstin').notNull().default('27AABCS1429B1Z5'),
  pan: text('pan').notNull().default('AABCS1429B'),
  supportEmail: text('supportEmail').notNull().default('support@smsports.in'),
  supportPhone: text('supportPhone').notNull().default('+91 22 4890 2211'),
  addressLine1: text('addressLine1')
    .notNull()
    .default('Plot 42, Sports Complex Industrial Estate, Lower Parel'),
  city: text('city').notNull().default('Mumbai'),
  state: text('state').notNull().default('Maharashtra'),
  stateCode: text('stateCode').notNull().default('27'),
  postalCode: text('postalCode').notNull().default('400013'),
  freeShippingThresholdPaise: integer('freeShippingThresholdPaise').notNull().default(199900),
  flatShippingPaise: integer('flatShippingPaise').notNull().default(9900),
  defaultGstRateBps: integer('defaultGstRateBps').notNull().default(1800),
  invoicePrefix: text('invoicePrefix').notNull().default('SMS-INV'),
  orderPrefix: text('orderPrefix').notNull().default('SMS-ORD'),
  returnWindowDays: integer('returnWindowDays').notNull().default(14),
  razorpayEnabled: boolean('razorpayEnabled').notNull().default(true),
  codEnabled: boolean('codEnabled').notNull().default(true),
  codMaxOrderPaise: integer('codMaxOrderPaise').notNull().default(1500000),
  whatsappEnabled: boolean('whatsappEnabled').notNull().default(false),
  smsEnabled: boolean('smsEnabled').notNull().default(false),
  maintenanceMode: boolean('maintenanceMode').notNull().default(false),
  updatedAt: timestamp('updatedAt', { mode: 'date', precision: 3 })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
