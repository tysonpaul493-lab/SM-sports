# SM SPORTS — DATABASE MIGRATION PLAN (PHASE 1)

**Source Schema Inspected:** `packages/database/prisma/schema.prisma` & `packages/database/prisma/migrations/20261212070559_init/migration.sql` (from `2a0592d`)  
**Target Stack:** PostgreSQL 17 + Drizzle ORM + Drizzle Kit + `pg` (`pg.Pool`)  
**Target Directory:** `packages/database/`

---

## 1. Migration Mandate & Safety Rules

1. **Zero Prisma:** Completely eliminate `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `prisma/schema.prisma`, `PrismaModule`, `PrismaService`, `$transaction`, `$queryRaw`, and `db:generate` scripts.
2. **Preserve Compatibility:** Every table name (PascalCase quoted identifier), column name (camelCase identifier), PostgreSQL enum name, foreign key, unique constraint, and index from `20261212070559_init/migration.sql` is preserved in Drizzle (`pgTable(...)` + `pgEnum(...)`) so existing production or staged databases suffer zero data loss.
3. **Monetary Integrity:** Every INR monetary column remains an `integer` representing **paise** (`100` paise = `₹1`).
4. **No Destructive Operations:** Never execute `DROP DATABASE` or destructive schema push against production. All schema evolutions use reviewed SQL migrations under `packages/database/drizzle/`.
5. **Local Development Database:** Because no production database exists yet, install PostgreSQL 17 locally (`sm_sports`), generate/verify version-controlled Drizzle SQL migrations, run a clean migration test + verification script, and document backup/restore + row-count verification steps.

---

## 2. Drizzle Package Architecture (`packages/database/`)

```text
packages/database/
  drizzle.config.ts
  package.json
  drizzle/
    0000_init.sql               # Baseline schema matching 17 enums + 42 tables + indexes + FKs
    0001_fts_and_triggers.sql   # PostgreSQL tsvector / GIN indexes & search optimization
    meta/
  src/
    client.ts                   # pg.Pool with SSL, timeouts, max connections & Drizzle instance
    index.ts                    # Exports db, pool, schema, eq/and/or/sql/desc/asc/etc. & closePool()
    schema/
      index.ts                  # Unified schema & Drizzle relational definitions
      enums.ts                  # All 17 pgEnum definitions
      roles-rbac.ts             # Role, Permission, RolePermission
      users-auth.ts             # User, RefreshToken, LoginAudit, Address
      catalog.ts                # Category, Brand, Product, ProductImage, ProductVariant, ProductAttribute
      inventory-suppliers.ts    # Inventory, StockMovement, Supplier, PurchaseOrder, PurchaseOrderItem
      cart-wishlist-coupons.ts  # Cart, CartItem, Wishlist, WishlistItem, Coupon, CouponUsage
      orders-payments.ts        # Order, OrderItem, OrderStatusHistory, Payment, PaymentWebhookEvent, Refund, Shipment, ReturnRequest, ReturnItem
      engagement-cms.ts         # Review, Notification, Banner, Article, Testimonial, NewsletterSubscriber, SupportTicket
      audit-settings.ts         # AuditLog, StoreSettings
    seed.ts                     # Development/test database seed (strictly blocked when NODE_ENV=production unless explicit override)
    bootstrap-admin.ts          # Interactive/env one-time Super Admin bootstrap script
    verify-schema.ts            # Table count, enum count, FK & critical record verification helper
```

---

## 3. Complete Entity Mapping (17 Enums & 42 Tables)

### PostgreSQL Enums (`schema/enums.ts` -> 17 Enums)
- `ProductStatus` (`DRAFT`, `PUBLISHED`, `ARCHIVED`)
- `StockMovementType` (`STOCK_IN`, `STOCK_OUT`, `ADJUSTMENT`, `RESERVE`, `RELEASE`, `DAMAGED`, `RETURNED`, `PURCHASE_RECEIPT`)
- `PurchaseOrderStatus` (`DRAFT`, `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`)
- `OrderStatus` (`PENDING`, `CONFIRMED`, `PROCESSING`, `PACKED`, `SHIPPED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`, `RETURN_REQUESTED`, `RETURNED`, `REFUNDED`)
- `PaymentStatus` (`PENDING`, `AUTHORIZED`, `PAID`, `FAILED`, `PARTIALLY_REFUNDED`, `REFUNDED`)
- `PaymentMethod` (`RAZORPAY_UPI`, `RAZORPAY_CARD`, `RAZORPAY_NETBANKING`, `RAZORPAY_WALLET`, `COD`)
- `GatewayPaymentStatus` (`CREATED`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`)
- `WebhookEventStatus` (`RECEIVED`, `PROCESSED`, `IGNORED`, `FAILED`)
- `RefundStatus` (`PENDING`, `PROCESSED`, `FAILED`)
- `CouponType` (`PERCENTAGE`, `FIXED_PAISE`, `FREE_SHIPPING`)
- `ShipmentStatus` (`PENDING`, `AWB_ASSIGNED`, `PICKUP_SCHEDULED`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `RTO`, `CANCELLED`)
- `ReturnStatus` (`REQUESTED`, `APPROVED`, `REJECTED`, `PICKUP_SCHEDULED`, `RECEIVED`, `REFUNDED`)
- `NotificationChannel` (`IN_APP`, `EMAIL`, `WHATSAPP`, `SMS`)
- `NotificationStatus` (`PENDING`, `SENT`, `FAILED`)
- `BannerPlacement` (`HERO_SLIDER`, `CAMPAIGN_TOP`, `MID_PROMO`, `CATEGORY_SPOTLIGHT`)
- `TicketPriority` (`LOW`, `MEDIUM`, `HIGH`, `URGENT`)
- `TicketStatus` (`OPEN`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `RESOLVED`, `CLOSED`)

### Tables by Domain Module (42 Tables)
| Domain File | PostgreSQL Tables Preserved | Critical Keys, Relations & Indexes |
|---|---|---|
| `roles-rbac.ts` | `Role`, `Permission`, `RolePermission` | Unique `Role.slug`, `Permission.slug`, composite FK `RolePermission(roleId, permissionId)` |
| `users-auth.ts` | `User`, `RefreshToken`, `LoginAudit`, `Address` | Unique `User.email`, `RefreshToken.tokenHash`, `emailVerificationToken`, `passwordResetToken`; `Address.userId -> User.id` |
| `catalog.ts` | `Category`, `Brand`, `Product`, `ProductImage`, `ProductVariant`, `ProductAttribute` | Self-FK `Category.parentId`; `Product.categoryId/brandId`; Unique `Product.slug`, `ProductVariant.sku`; Gallery `sortOrder` index |
| `inventory-suppliers.ts` | `Inventory`, `StockMovement`, `Supplier`, `PurchaseOrder`, `PurchaseOrderItem` | Unique `Inventory.variantId`; immutable `StockMovement` audit ledger; `PurchaseOrder.poNumber` unique |
| `cart-wishlist-coupons.ts` | `Cart`, `CartItem`, `Wishlist`, `WishlistItem`, `Coupon`, `CouponUsage` | Unique `Cart.userId`, `Cart.guestSessionId`, `CartItem(cartId, variantId)`, `WishlistItem(wishlistId, productId)`, `Coupon.code` |
| `orders-payments.ts` | `Order`, `OrderItem`, `OrderStatusHistory`, `Payment`, `PaymentWebhookEvent`, `Refund`, `Shipment`, `ReturnRequest`, `ReturnItem` | Unique `Order.orderNumber`, `invoiceNumber`, `Payment.razorpayOrderId`, `PaymentWebhookEvent.eventId`; FKs cascading/restricting safely |
| `engagement-cms.ts` | `Review`, `Notification`, `Banner`, `Article`, `Testimonial`, `NewsletterSubscriber`, `SupportTicket` | Unique `Review(productId, userId)`, `Article.slug`, `NewsletterSubscriber.email`; placement/status indexes |
| `audit-settings.ts` | `AuditLog`, `StoreSettings` | `AuditLog(actorId, entityType, entityId, createdAt)` index; singleton `StoreSettings` (`default`) |

---

## 4. PostgreSQL Full-Text Search & Index Strategy (Replacing Meilisearch)

Create GIN indexes via custom SQL migration (`0001_fts_and_triggers.sql`) alongside `pg_trgm` (if extension permitted) or pure PostgreSQL `to_tsvector`:
- Weighted `tsvector` expression / generated index on `Product` (`name`, `shortDescription`, `description`, `skuPrefix`) joined with `Brand.name`, `Category.name`, and `ProductVariant.sku`.
- B-tree & partial indexes for active status (`Product.status = 'PUBLISHED'`), `isFeatured`, `isBestSeller`, `isTrending`, `isNewArrival`, `pricePaise`, `Order(createdAt DESC)`, and `Order(status, paymentStatus)`.
- Zero external search daemon required.

---

## 5. Transaction & Data Integrity Rules

Mandatory `await this.drizzle.db.transaction(async (tx) => { ... })` boundaries:
- **Checkout Reservation:** Lock `Inventory` rows (`SELECT ... FOR UPDATE`), verify `(quantityOnHand - quantityReserved) >= item.quantity`, increment `quantityReserved`, log `RESERVE` in `StockMovement`, atomically claim `Coupon` (`UPDATE "Coupon" SET "usedCount" = "usedCount" + 1 WHERE id = ... AND ("usageLimit" IS NULL OR "usedCount" < "usageLimit")`), insert `Order` + `OrderItem` + `Payment`. Perform Razorpay order creation HTTP call **outside** the PostgreSQL lock window (then persist `razorpayOrderId`).
- **Payment Capture & Webhook Idempotency:** Insert `PaymentWebhookEvent` (`ON CONFLICT ("eventId") DO NOTHING`) or `FOR UPDATE` on `Payment` so signature verification + webhook never double-deduct stock or create duplicate `STOCK_OUT` movements.
- **Cancel / Refund / Purchase Order Receive / Stock Adjustment:** Always pair inventory deltas with `StockMovement` ledger entries inside the same transaction.

---

## 6. Verification Procedure (Pre- & Post-Migration)

1. Generate SQL via `drizzle-kit generate` and inspect diff against `20261212070559_init/migration.sql`.
2. Backup step (for existing DBs): `pg_dump --format=custom --no-owner --file=backup_pre_drizzle.dump "$DATABASE_URL"`.
3. Run migration on clean PostgreSQL database `sm_sports`.
4. Verify in PostgreSQL (`information_schema.tables`, `pg_type`, `information_schema.table_constraints`):
   - Exactly **42** base tables present.
   - Exactly **17** enum types present.
   - All foreign keys, unique constraints, and FTS GIN indexes verified.
   - Seed script creates realistic sports data with balanced inventory & non-zero counts; production mode blocks demo seeding and uses `bootstrap-admin.ts` only.
